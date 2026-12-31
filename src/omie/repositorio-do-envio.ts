import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerTudo } from "@/lib/ler-tudo";
import { SELECT_DA_FILA, type TituloDaFila } from "./envio";
import type { RepositorioDoEnvio } from "./enviar";
import { lerPacientesDasContas } from "@/contas/consultar-contas";
import { lerFavorecido } from "./favorecido";
import type { EnvioDaConta } from "./estado-da-conta";

/** Junta o nome do paciente às contas a receber do título (ADR-0011), para a observação. Só a conta de paciente tem nome. */
async function comPacientes(db: SupabaseClient, titulos: TituloDaFila[]): Promise<TituloDaFila[]> {
  const ids = [...new Set(titulos.filter((t) => t.tipo === "conta" && t.natureza === "receber").flatMap((t) => t.contas.map(Number)))];
  if (ids.length === 0) return titulos;
  const nomes = await lerPacientesDasContas(db, ids);
  return titulos.map((t) => {
    if (t.tipo !== "conta" || t.natureza !== "receber") return t;
    const pacientes = t.contas.map((c) => nomes.get(Number(c))).filter((n): n is string => Boolean(n));
    return pacientes.length ? { ...t, pacientes } : t;
  });
}

/** A fila inteira, ou só estas chaves. Sempre do banco: a tela nunca diz o que vai. */
export async function lerFilaDoOmie(db: SupabaseClient, chaves: readonly string[] | null = null): Promise<TituloDaFila[]> {
  return comPacientes(db, await lerTudo<TituloDaFila>(
    (de, ate) =>
      db
        .rpc("fila_do_omie", { p_chaves: chaves })
        .select(SELECT_DA_FILA)
        .order("vencimento")
        .order("chave")
        .range(de, ate) as unknown as PromiseLike<{ data: TituloDaFila[] | null; error: { message: string } | null }>,
    "fila do Omie",
  ));
}

/**
 * Os títulos da fila que contêm estas contas (a taxa de cartão vai com o dia inteiro). Uma leitura só: achar as chaves e
 * depois ler a fila por elas calculava a fila inteira duas vezes, e a confirmação estourava o tempo do banco (issue 48).
 */
export async function lerFilaDasContas(db: SupabaseClient, ids: readonly number[]): Promise<TituloDaFila[]> {
  return comPacientes(db, await lerTudo<TituloDaFila>(
    (de, ate) =>
      db
        .rpc("fila_do_omie", { p_chaves: null })
        .select(SELECT_DA_FILA)
        .overlaps("contas", [...ids])
        .order("vencimento")
        .order("chave")
        .range(de, ate) as unknown as PromiseLike<{ data: TituloDaFila[] | null; error: { message: string } | null }>,
    "fila do Omie",
  ));
}

/** Grava cada resultado no banco, que audita com o usuário (nulo: o envio automático). Falha ao gravar para o envio: nada fica sem registro. */
export function repositorioDoEnvio(db: SupabaseClient, usuarioId: string | null): RepositorioDoEnvio {
  return {
    lerFila: (chaves) => lerFilaDoOmie(db, chaves),
    lerFavorecido: async (t) => {
      const { data, error } = await db.rpc("favorecido_do_titulo", {
        p_chave: t.chave,
        p_app: t.app,
        p_codigo: t.cliente_codigo_omie,
        p_integracao: t.cliente_integracao,
        p_conta_corrente: t.id_conta_corrente,
        p_contas: t.contas,
      });
      if (error) throw new Error(error.message);
      return lerFavorecido(data);
    },
    registrarEnvio: async ({ titulo, payload, codigoOmie, erro, resposta }) => {
      const { error } = await db.rpc("registrar_envio_omie", {
        p_chave: titulo.chave,
        p_app: titulo.app,
        p_natureza: titulo.natureza,
        p_tipo: titulo.tipo,
        p_contas: titulo.contas,
        p_origem: titulo.origem,
        p_payload: payload,
        p_codigo_omie: codigoOmie,
        p_erro: erro,
        p_resposta: resposta ?? null,
        p_usuario: usuarioId,
      });
      if (error) throw new Error(`registrar o envio de ${titulo.chave}: ${error.message}`);
    },
    registrarCadastroCriado: async ({ app, integracao, codigoOmie, nome }) => {
      const { error } = await db.rpc("registrar_cadastro_criado_no_omie", {
        p_app: app,
        p_integracao: integracao,
        p_codigo_omie: codigoOmie,
        p_nome: nome,
        p_usuario: usuarioId,
      });
      if (error) throw new Error(`registrar o cadastro ${integracao}: ${error.message}`);
    },
  };
}

/**
 * O último envio do título de cada conta (issue 51): estado e erro, para a linha da tabela de contas. Lê só
 * `omie_envio_contas` e `omie_envios`, sem montar a fila inteira. Conta que nunca foi enviada não aparece.
 */
const PESO: Record<EnvioDaConta["estado"], number> = { enviado: 3, pendente: 2, cancelado: 1 };

export async function lerEnviosDasContas(db: SupabaseClient, ids: readonly number[]): Promise<Map<number, EnvioDaConta>> {
  const lotes: number[][] = [];
  for (let i = 0; i < ids.length; i += 300) lotes.push(ids.slice(i, i + 300));
  const respostas = await Promise.all(
    lotes.map((lote) =>
      db
        .from("omie_envio_contas")
        .select("conta_id, envio:omie_envios!inner(chave, estado, ultimo_erro, excluido_em, app, natureza, codigo_omie)")
        .in("conta_id", lote),
    ),
  );
  type Envio = { chave: string; estado: EnvioDaConta["estado"]; ultimo_erro: string | null; excluido_em: string | null; app: string; natureza: string; codigo_omie: string | null };
  const porConta = new Map<number, EnvioDaConta>();
  const titulo = new Map<number, Envio>();
  for (const { data, error } of respostas) {
    if (error) throw new Error(`envios das contas ao Omie: ${error.message}`);
    for (const l of (data ?? []) as unknown as { conta_id: number; envio: Envio }[]) {
      // A conta pode ter um título cancelado e um novo: vale o enviado, depois o pendente, por último o cancelado.
      const atual = porConta.get(Number(l.conta_id));
      if (atual && PESO[atual.estado] >= PESO[l.envio.estado]) continue;
      porConta.set(Number(l.conta_id), { chave: l.envio.chave, estado: l.envio.estado, erro: l.envio.ultimo_erro, excluidaEm: l.envio.excluido_em });
      titulo.set(Number(l.conta_id), l.envio);
    }
  }
  // A data da baixa dos títulos enviados (issue 28). São poucos: só o que foi ao Omie.
  const pagos = await lerBaixas(db, [...titulo.values()].filter((e) => e.estado === "enviado" && e.codigo_omie));
  for (const [id, e] of titulo) {
    const pagoEm = pagos.get(`${e.app}:${e.natureza}:${e.codigo_omie}`);
    if (pagoEm) porConta.set(id, { ...porConta.get(id)!, pagoEm });
  }
  return porConta;
}

/** A data da baixa no Omie de cada título pago, por "app:natureza:código". Título em aberto não entra. */
export async function lerBaixas(
  db: SupabaseClient,
  titulos: readonly { app: string | null; natureza: string; codigo_omie: string | null }[],
): Promise<Map<string, string>> {
  const codigos = [...new Set(titulos.map((t) => t.codigo_omie).filter((c): c is string => Boolean(c)))];
  const pagos = new Map<string, string>();
  for (let i = 0; i < codigos.length; i += 300) {
    const { data, error } = await db
      .from("omie_baixas")
      .select("app, natureza, codigo_titulo, data_baixa")
      .in("codigo_titulo", codigos.slice(i, i + 300))
      .gt("valor_pago", 0);
    if (error) throw new Error(`baixas do Omie: ${error.message}`);
    for (const b of (data ?? []) as { app: string; natureza: string; codigo_titulo: string; data_baixa: string | null }[]) {
      if (b.data_baixa) pagos.set(`${b.app}:${b.natureza}:${b.codigo_titulo}`, b.data_baixa);
    }
  }
  return pagos;
}
