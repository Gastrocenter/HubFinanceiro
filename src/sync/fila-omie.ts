import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appsConfigurados, criarClienteOmie, variaveisDoApp, type ClienteOmie } from "@/conectores/omie/cliente";
import { executarJobOmie, type JobOmie, type RepositorioOmie, type ResultadoDoJobOmie } from "@/conectores/omie/executar-job";
import { SERVICOS, dataDoOmie, type TipoOmie } from "@/conectores/omie/servicos";
import { planejarVarredura } from "@/conectores/omie/varredura";
import { interpretarAviso } from "@/conectores/omie/webhook";
import { relogioReal, type Relogio } from "@/conectores/prodoctor/limitador";

function falhar(contexto: string, erro: { message: string } | null) {
  if (erro) throw new Error(`${contexto}: ${erro.message}`);
}

type LinhaDeJob = {
  id: number;
  app: string;
  tipo: TipoOmie;
  modo: "listar" | "consultar";
  filtro: Record<string, unknown>;
  completa: boolean;
  proxima_pagina: number;
};

export function criarRepositorioOmie(db: SupabaseClient) {
  const repositorio: RepositorioOmie & {
    reivindicar: (posseSegundos: number) => Promise<JobOmie | null>;
    liberar: (jobId: string) => Promise<void>;
  } = {
    async reivindicar(posseSegundos) {
      const { data, error } = await db.rpc("reivindicar_job_omie", { p_posse_segundos: posseSegundos });
      falhar("reivindicar job do Omie", error);
      const l = (data as LinhaDeJob[] | null)?.[0];
      return l
        ? { id: String(l.id), app: l.app, tipo: l.tipo, modo: l.modo, filtro: l.filtro, completa: l.completa, proximaPagina: l.proxima_pagina }
        : null;
    },

    async salvarPagina(job, pagina, pedido, bruto) {
      const { error } = await db
        .from("omie_payload_bruto")
        .upsert({ job_id: Number(job.id), app: job.app, tipo: job.tipo, pedido, pagina, payload: bruto }, { onConflict: "job_id,pagina" });
      falhar(`salvar página ${pagina} do job ${job.id} do Omie`, error);
    },

    async gravarRegistros(job, tipo, registros) {
      const agora = new Date().toISOString();
      // Uma página pode repetir um código (o Omie pagina por data): fica a última versão.
      const unicos = [...new Map(registros.map((r) => [r.codigoOmie, r])).values()];
      const { error } = await db.from("omie_registros").upsert(
        unicos.map((r) => ({
          app: job.app,
          tipo,
          codigo_omie: r.codigoOmie,
          codigo_integracao: r.codigoIntegracao,
          descricao: r.descricao,
          alterado_no_omie: r.alteradoNoOmie,
          dados: r.dados,
          excluido: false,
          ultimo_job: Number(job.id),
          ultima_leitura: agora,
        })),
        { onConflict: "app,tipo,codigo_omie" },
      );
      falhar(`gravar ${tipo} do Omie (job ${job.id})`, error);
    },

    async marcarExcluido(job, tipo, codigoOmie) {
      const { error } = await db
        .from("omie_registros")
        .update({ excluido: true, ultimo_job: Number(job.id), ultima_leitura: new Date().toISOString() })
        .match({ app: job.app, tipo, codigo_omie: codigoOmie });
      falhar(`marcar ${tipo} ${codigoOmie} como excluído`, error);
    },

    async gravarBaixas(job, baixas) {
      const { error } = await db.rpc("gravar_baixas_do_omie", {
        p_app: job.app,
        p_job_id: Number(job.id),
        p_baixas: baixas.map((b) => ({
          natureza: b.natureza,
          codigo_titulo: b.codigoTitulo,
          codigo_integracao: b.codigoIntegracao,
          status: b.status,
          liquidado: b.liquidado,
          valor_pago: b.valorPago,
          valor_aberto: b.valorAberto,
          data_baixa: b.dataBaixa,
        })),
      });
      falhar(`gravar baixas do Omie (job ${job.id})`, error);
    },

    async marcarAusentes(jobId) {
      const { data, error } = await db.rpc("marcar_ausentes_omie", { p_job_id: Number(jobId) });
      falhar(`marcar ausentes do job ${jobId} do Omie`, error);
      return data as number;
    },

    async avancar(jobId, proximaPagina) {
      const { error } = await db
        .from("omie_jobs")
        .update({ proxima_pagina: proximaPagina, atualizado_em: new Date().toISOString() })
        .eq("id", Number(jobId));
      falhar(`avançar job ${jobId} do Omie`, error);
    },

    async concluir(jobId) {
      const agora = new Date().toISOString();
      const { error } = await db
        .from("omie_jobs")
        .update({ estado: "concluido", posse_ate: null, concluido_em: agora, ultimo_erro: null, atualizado_em: agora })
        .eq("id", Number(jobId));
      falhar(`concluir job ${jobId} do Omie`, error);
    },

    async registrarErro(jobId, mensagem, definitivo) {
      const { error } = await db.rpc("registrar_erro_job_omie", { p_id: Number(jobId), p_mensagem: mensagem, p_definitivo: definitivo });
      falhar(`registrar erro do job ${jobId} do Omie`, error);
    },

    async liberar(jobId) {
      const { error } = await db.rpc("liberar_job_omie", { p_id: Number(jobId) });
      falhar(`liberar job ${jobId} do Omie`, error);
    },
  };
  return repositorio;
}

/** Enfileira a varredura do dia dos apps com credencial. Idempotente no mesmo dia. */
export async function enfileirarVarreduraOmie(db: SupabaseClient, dia: string, ambiente = process.env) {
  const configurados = appsConfigurados(ambiente);
  if (configurados.length === 0) return 0;

  const { data: apps, error } = await db.from("omie_apps").select("codigo, data_de_corte").in("codigo", configurados);
  falhar("ler apps do Omie", error);
  const { data: ultimas, error: erroUltimas } = await db
    .from("omie_jobs")
    .select("app, tipo, concluido_em")
    .eq("estado", "concluido")
    .eq("modo", "listar")
    .in("app", configurados)
    .order("concluido_em", { ascending: false })
    .limit(500);
  falhar("ler últimas leituras do Omie", erroUltimas);

  const ultimaLeitura = new Map<string, string>();
  for (const u of ultimas ?? []) {
    const chave = `${u.app}:${u.tipo}`;
    if (!ultimaLeitura.has(chave)) ultimaLeitura.set(chave, diaEmSaoPaulo(new Date(u.concluido_em as string)));
  }

  const linhas = planejarVarredura({
    apps: (apps ?? []).map((a) => ({ codigo: a.codigo as string, dataDeCorte: (a.data_de_corte as string | null) ?? null })),
    dia,
    ultimaLeitura,
  });
  const { data, error: erroFila } = await db
    .from("omie_jobs")
    .upsert(linhas, { onConflict: "chave_idempotencia", ignoreDuplicates: true })
    .select("id");
  falhar("enfileirar varredura do Omie", erroFila);
  return data?.length ?? 0;
}

export function diaEmSaoPaulo(data: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(data);
}

/** As chaves dos apps configurados, para reconhecer o app de um aviso. */
export function chavesDosApps(ambiente: Record<string, string | undefined> = process.env): Record<string, string> {
  return Object.fromEntries(appsConfigurados(ambiente).map((app) => [app, ambiente[variaveisDoApp(app).chave]!]));
}

/**
 * Guarda o aviso do webhook como chegou e, se ele pede algo, enfileira o job. O mesmo aviso entregue de novo
 * (mesmo `messageId`) não duplica nada. Devolve o que foi feito, para o log.
 */
export async function registrarAviso(db: SupabaseClient, payload: unknown, agora = new Date()) {
  const aviso = interpretarAviso(payload, chavesDosApps());
  const { data: evento, error } = await db
    .from("omie_webhook_eventos")
    .upsert({ mensagem_id: aviso.mensagemId, app: aviso.app, topico: aviso.topico, payload }, { onConflict: "mensagem_id", ignoreDuplicates: true })
    .select("id")
    .maybeSingle();
  falhar("guardar aviso do Omie", error);
  // Repetido: o primeiro já enfileirou.
  if (!evento) return { repetido: true, app: aviso.app, topico: aviso.topico, job: null };
  if (!aviso.acao || !aviso.app) return { repetido: false, app: aviso.app, topico: aviso.topico, job: null };

  const { tipo, modo } = aviso.acao;
  const hoje = dataDoOmie(diaEmSaoPaulo(agora));
  const filtroDeAlteracao = SERVICOS[tipo].filtroDeAlteracao;
  const job =
    aviso.acao.modo === "consultar"
      ? { filtro: { codigo: aviso.acao.codigo }, completa: false }
      : filtroDeAlteracao
        ? { filtro: filtroDeAlteracao(hoje, hoje), completa: false }
        : { filtro: {}, completa: true };
  const { data: criado, error: erroJob } = await db
    .from("omie_jobs")
    .upsert(
      { app: aviso.app, tipo, modo, ...job, chave_idempotencia: `webhook:${aviso.mensagemId ?? `evento-${evento.id}`}` },
      { onConflict: "chave_idempotencia", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();
  falhar("enfileirar aviso do Omie", erroJob);
  // A baixa do título vem dos movimentos (issue 28): relê os dele, pelo código.
  if (aviso.movimentosDoTitulo) {
    const { error: erroMovimentos } = await db.from("omie_jobs").upsert(
      {
        app: aviso.app,
        tipo: "movimento",
        modo: "listar",
        filtro: { nCodTitulo: Number(aviso.movimentosDoTitulo) },
        completa: false,
        chave_idempotencia: `webhook:${aviso.mensagemId ?? `evento-${evento.id}`}:movimentos`,
      },
      { onConflict: "chave_idempotencia", ignoreDuplicates: true },
    );
    falhar("enfileirar movimentos do título", erroMovimentos);
  }
  if (criado) {
    const { error: erroLigar } = await db.from("omie_webhook_eventos").update({ job_id: criado.id }).eq("id", evento.id);
    falhar("ligar aviso ao job", erroLigar);
  }
  return { repetido: false, app: aviso.app, topico: aviso.topico, job: criado?.id ?? null };
}

export type ResumoDaRodadaOmie = { processados: { jobId: string; app: string; tipo: TipoOmie; resultado: ResultadoDoJobOmie }[] };

/** Pega jobs da fila do Omie e executa até o prazo. A posse no banco garante um job por rodada. */
export async function processarFilaOmie({
  db,
  ambiente = process.env,
  relogio = relogioReal,
  prazoFinal,
  posseSegundos = 360,
}: {
  db: SupabaseClient;
  ambiente?: Record<string, string | undefined>;
  relogio?: Relogio;
  prazoFinal: number;
  posseSegundos?: number;
}): Promise<ResumoDaRodadaOmie> {
  const repositorio = criarRepositorioOmie(db);
  const clientes = new Map<string, ClienteOmie>();
  const processados: ResumoDaRodadaOmie["processados"] = [];

  while (relogio.agora() < prazoFinal) {
    const job = await repositorio.reivindicar(posseSegundos);
    if (!job) break;

    let cliente = clientes.get(job.app);
    if (!cliente) {
      try {
        cliente = criarClienteOmie({ app: job.app, ambiente, relogio });
        clientes.set(job.app, cliente);
      } catch (erro) {
        // Credencial ausente: só volta a funcionar quando alguém configurar.
        await repositorio.registrarErro(job.id, (erro as Error).message, true);
        processados.push({ jobId: job.id, app: job.app, tipo: job.tipo, resultado: "falhou" });
        continue;
      }
    }
    const resultado = await executarJobOmie(job, { cliente, repositorio, relogio, prazoFinal });
    if (resultado === "pausado") await repositorio.liberar(job.id);
    processados.push({ jobId: job.id, app: job.app, tipo: job.tipo, resultado });
  }
  // Categoria ou departamento que mudou no Omie muda o que falta às contas (issue 25): confere as pendências do de-para.
  if (processados.some((p) => p.resultado === "concluido" && (p.tipo === "categoria" || p.tipo === "departamento"))) {
    const { error } = await db.rpc("conferir_de_para_do_omie");
    falhar("conferir de-para do Omie", error);
  }
  // A baixa de um título no Omie decide se a mudança no ProDoctor volta para a fila ou vira pendência (issue 26), e é
  // conferida com a do ProDoctor (issue 28).
  const TIPOS_DE_TITULO: TipoOmie[] = ["conta_pagar", "conta_receber", "movimento"];
  if (processados.some((p) => p.resultado === "concluido" && TIPOS_DE_TITULO.includes(p.tipo))) {
    const { error } = await db.rpc("conferir_envios_do_omie");
    falhar("conferir envios ao Omie", error);
  }
  return { processados };
}

