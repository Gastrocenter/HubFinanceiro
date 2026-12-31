import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ContaCandidata } from "@/conciliacao/sugerir-par";
import type { EstadoDaLinha } from "@/conciliacao/resumo";
import { lerTudo } from "@/lib/ler-tudo";

/**
 * Uma conta corrente do Omie que pode ter extrato: as ativas, sem a "Caixinha" (dinheiro em espécie). Cada uma é da
 * unidade do seu app (`omie_apps.unidades`): a aba de unidade mostra só os bancos dela.
 */
export type ContaCorrente = {
  app: string;
  codigo: string;
  descricao: string;
  chave: string;
  unidades: string[];
  /** O extrato da Omie.CASH vem direto do Omie; o dos outros bancos pode vir de um arquivo. */
  omieCash: boolean;
  /** Agência e conta do cadastro no Omie, para conferir com o arquivo. */
  numero: string | null;
};

/** O código de banco da Omie.CASH no cadastro do Omie, o mesmo de `conta_do_omie_cash` no banco. */
const BANCO_DA_OMIE_CASH = "450";

export async function lerContasCorrentes(db: SupabaseClient): Promise<ContaCorrente[]> {
  const [{ data, error }, { data: apps, error: e2 }] = await Promise.all([
    db.from("omie_registros").select("app, codigo_omie, dados").eq("tipo", "conta_corrente").eq("excluido", false),
    db.from("omie_apps").select("codigo, unidades"),
  ]);
  if (error) throw new Error(error.message);
  if (e2) throw new Error(e2.message);
  const unidadesDoApp = new Map((apps ?? []).map((a) => [a.codigo as string, (a.unidades ?? []) as string[]]));
  return (data ?? [])
    .filter((r) => {
      const d = (r.dados ?? {}) as Record<string, unknown>;
      return d.inativo !== "S" && d.bloqueado !== "S" && d.tipo_conta_corrente !== "CX";
    })
    .map((r) => {
      const d = (r.dados ?? {}) as Record<string, unknown>;
      return {
        app: r.app as string,
        codigo: r.codigo_omie as string,
        descricao: String(d.descricao ?? r.codigo_omie),
        chave: `${r.app}:${r.codigo_omie}`,
        unidades: unidadesDoApp.get(r.app as string) ?? [],
        omieCash: String(d.codigo_banco ?? "") === BANCO_DA_OMIE_CASH,
        numero: d.numero_conta_corrente ? `${d.codigo_agencia ?? ""}${d.numero_conta_corrente}` : null,
      };
    })
    .sort((a, b) => a.app.localeCompare(b.app) || a.descricao.localeCompare(b.descricao, "pt-BR"));
}

export type LinhaComEstado = {
  id: string;
  data: string;
  valor: string;
  historico: string;
  documento: string | null;
  categoria: string | null;
  conciliadoNoOmieEm: string | null;
  estado: EstadoDaLinha;
  contaId: string | null;
  motivo: string | null;
  noOmie: boolean;
  /** Veio de um arquivo do banco: não existe no Omie, então não há o que marcar lá. */
  deArquivo: boolean;
  por: string | null;
  em: string | null;
};

type Conciliacao = { estado: "conciliada" | "ignorada"; conta_id: number | null; motivo: string | null; no_omie: string; por: string | null; em: string };

export async function lerLinhasDoExtrato(db: SupabaseClient, app: string, conta: string, de: string, ate: string): Promise<LinhaComEstado[]> {
  const linhas = await lerTudo<{
    id: number;
    data: string;
    valor: string | number;
    historico: string;
    documento: string | null;
    categoria: string | null;
    conciliado_no_omie_em: string | null;
    conciliacoes: Conciliacao | Conciliacao[] | null;
    extrato_leituras: { fonte: string } | { fonte: string }[] | null;
  }>((de_, ate_) =>
    db
      .from("extrato_linhas")
      .select("id, data, valor, historico, documento, categoria, conciliado_no_omie_em, conciliacoes(estado, conta_id, motivo, no_omie, por, em), extrato_leituras(fonte)")
      .eq("app", app)
      .eq("conta_corrente", conta)
      .gte("data", de)
      .lte("data", ate)
      .order("data")
      .order("id")
      .range(de_, ate_),
    "Linhas do extrato",
  );
  return linhas.map((l) => {
    const leitura = Array.isArray(l.extrato_leituras) ? l.extrato_leituras[0] : l.extrato_leituras;
    const c = Array.isArray(l.conciliacoes) ? (l.conciliacoes[0] ?? null) : l.conciliacoes;
    return {
      id: String(l.id),
      data: l.data,
      valor: String(l.valor),
      historico: l.historico,
      documento: l.documento,
      categoria: l.categoria,
      conciliadoNoOmieEm: l.conciliado_no_omie_em,
      estado: c?.estado ?? "pendente",
      contaId: c?.conta_id != null ? String(c.conta_id) : null,
      motivo: c?.motivo ?? null,
      noOmie: c?.no_omie === "marcada",
      deArquivo: leitura?.fonte === "arquivo",
      por: c?.por ?? null,
      em: c?.em ?? null,
    };
  });
}

/** O que o Hub já tem da conta no período do arquivo, para não importar de novo. */
export function lerLinhasParaComparar(db: SupabaseClient, app: string, conta: string, de: string, ate: string) {
  return lerTudo<{ codigo: string; data: string; valor: string }>(
    (i, f) =>
      db
        .from("extrato_linhas")
        .select("codigo:codigo_omie, data, valor::text")
        .eq("app", app)
        .eq("conta_corrente", conta)
        .gte("data", de)
        .lte("data", ate)
        .order("id")
        .range(i, f),
    "Linhas do extrato para comparar",
  );
}

/** A última importação por arquivo desta conta, para mostrar e poder desfazer. */
export async function lerUltimaImportacao(db: SupabaseClient, app: string, conta: string) {
  const { data, error } = await db
    .from("extrato_leituras")
    .select("id, de, ate, por, recebido_em")
    .eq("app", app)
    .eq("conta_corrente", conta)
    .eq("fonte", "arquivo")
    .order("recebido_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { id: String(data.id), de: data.de as string, ate: data.ate as string, por: data.por as string | null, em: data.recebido_em as string } : null;
}

/** O saldo da leitura que vai até a data mais recente: importar um mês antigo depois não o troca. */
export async function lerSaldoDoExtrato(db: SupabaseClient, app: string, conta: string) {
  const { data, error } = await db
    .from("extrato_leituras")
    .select("saldo_atual::text, ate, recebido_em, fonte")
    .eq("app", app)
    .eq("conta_corrente", conta)
    .order("ate", { ascending: false })
    .order("recebido_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { deArquivo: data.fonte === "arquivo", saldoAtual: data.saldo_atual === null ? null : String(data.saldo_atual), ate: data.ate as string, lidoEm: data.recebido_em as string } : null;
}

export type Candidata = ContaCandidata & { numero: string; natureza: string; efetivada: boolean };

export async function lerCandidatas(db: SupabaseClient, app: string, conta: string, de: string, ate: string): Promise<Candidata[]> {
  const { data, error } = await db.rpc("candidatas_da_conciliacao", { p_app: app, p_conta_corrente: conta, p_de: de, p_ate: ate });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: number; data: string; valor: string | number; nome: string; descricao: string; natureza: string; efetivada: boolean; numero: string }[]).map(
    (c) => ({
      id: String(c.id),
      data: c.data,
      valor: String(c.valor),
      nome: c.nome,
      descricao: c.descricao,
      numero: c.numero,
      natureza: c.natureza,
      efetivada: c.efetivada,
    }),
  );
}

/** As contas já conciliadas, para mostrar o par na aba Conciliados. De paciente, o nome já vem nulo (D-1). */
export async function lerContasConciliadas(db: SupabaseClient, ids: readonly string[]) {
  const mapa = new Map<string, { nome: string; numero: string; descricao: string }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from("contas_pagar_receber")
      .select("id, numero, cliente_fornecedor, tipo_cliente_fornecedor, nome_grupo_receita_despesa")
      .in("id", ids.slice(i, i + 200).map(Number));
    if (error) throw new Error(error.message);
    for (const c of data ?? [])
      mapa.set(String(c.id), {
        nome: c.cliente_fornecedor ?? c.tipo_cliente_fornecedor ?? "",
        numero: c.numero,
        descricao: c.nome_grupo_receita_despesa ?? "",
      });
  }
  return mapa;
}
