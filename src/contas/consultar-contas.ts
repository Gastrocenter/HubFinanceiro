import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerTudo } from "@/lib/ler-tudo";
import { chaveDaForma } from "./forma";
import type { FiltrosDeContas } from "./filtros";
import type { DetalheDaConta } from "./exportar";
import type { UnidadeDoPlano } from "./unidade-do-plano";
import type { ProntidaoDoBanco } from "@/omie/prontidao";

export type Natureza = "pagar" | "receber";

/** Uma linha da tabela (D-9). Dinheiro em texto exato (ADR-0004); o nome do paciente vem no fornecedor (ADR-0011). */
export type LinhaDeConta = {
  id: number;
  codigo_local: string;
  numero: string;
  data_inclusao: string | null;
  data_vencimento: string | null;
  data_efetivacao: string | null;
  situacao: string;
  vencida: boolean;
  fornecedor: string | null;
  categoria_id: number | null;
  categoria: string;
  categoria_slug: string;
  item: string;
  valor: string;
  efetivado: string;
  /** Depois do corte, a conta enviada tem a baixa do Omie, não a do ProDoctor (issue 28). */
  baixa_pelo_omie: boolean;
};

export type TotaisDeContas = { contas: number; em_aberto: string; vencido: string; efetivado: string };

/** Menu de categorias (D-8): a linha da categoria tem `item` nulo e vem antes das linhas dos seus itens. */
export type LinhaDoResumo = {
  ordem: number;
  categoria_id: number | null;
  categoria: string;
  categoria_slug: string;
  item: string | null;
  contas: number;
  em_aberto: string;
  efetivado: string;
};

const parametros = (natureza: Natureza, f: FiltrosDeContas) => ({
  p_natureza: natureza,
  p_aba: f.aba,
  p_de: f.de,
  p_ate: f.ate,
  p_tipo_data: f.tipoDeData,
  p_situacoes: f.situacoes,
  p_categorias: f.categorias,
  p_fornecedor: f.fornecedor,
});

/** Lista, cartões e menu de categorias de uma página, todos sobre os mesmos filtros (S4). */
export async function consultarContas(db: SupabaseClient, natureza: Natureza, f: FiltrosDeContas) {
  const p = parametros(natureza, f);
  // O menu de categorias ignora o filtro de categoria: senão, marcar uma escondia as outras do próprio menu.
  const semCategoria = { ...p, p_categorias: [] };
  const [linhas, totais, resumo] = await Promise.all([
    lerLinhas(db, natureza, f),
    db.rpc("totais_contas_filtradas", p).single(),
    db.rpc("resumo_por_categoria", semCategoria),
  ]);
  if (totais.error) throw new Error(`totais de contas a ${natureza}: ${totais.error.message}`);
  if (resumo.error) throw new Error(`resumo por categoria a ${natureza}: ${resumo.error.message}`);
  return {
    linhas: linhas as LinhaDeConta[],
    totais: totais.data as TotaisDeContas,
    resumo: (resumo.data ?? []) as LinhaDoResumo[],
  };
}

/** Só os totais de um filtro: os prazos da fila de trabalho somam pela mesma função da tabela. */
export async function lerTotais(db: SupabaseClient, natureza: Natureza, f: FiltrosDeContas): Promise<TotaisDeContas> {
  const { data, error } = await db.rpc("totais_contas_filtradas", parametros(natureza, f)).single();
  if (error) throw new Error(`totais de contas a ${natureza}: ${error.message}`);
  return data as TotaisDeContas;
}

/** Todas as linhas de um filtro, na ordem da tabela. Página a página: o PostgREST corta uma resposta em 1000 linhas. */
export const lerLinhas = (db: SupabaseClient, natureza: Natureza, f: FiltrosDeContas) =>
  lerTudo<LinhaDeConta>((de, ate) => db.rpc("listar_contas", parametros(natureza, f)).range(de, ate), `listar contas a ${natureza}`);

/** Monta o mapa id → unidade do plano, só com os valores que `unidade_do_plano` pode devolver. */
export function unidadesPorConta(
  linhas: readonly { id: number | string; unidade_do_plano: string | null }[],
): Map<number, UnidadeDoPlano> {
  const porId = new Map<number, UnidadeDoPlano>();
  for (const l of linhas) {
    if (l.unidade_do_plano === "stella" || l.unidade_do_plano === "sabin" || l.unidade_do_plano === "caixa") {
      porId.set(Number(l.id), l.unidade_do_plano);
    }
  }
  return porId;
}

/**
 * Unidade de cada conta da tabela pela coluna gravada `unidade_do_plano` (a mesma que filtra a aba). `codigo_local` é o
 * local do ProDoctor e fica "1" para todas, inclusive as do Sabin; a unidade só vem do plano.
 */
export async function lerUnidadesDasContas(
  db: SupabaseClient,
  ids: readonly number[],
): Promise<Map<number, UnidadeDoPlano>> {
  const LOTE = 300;
  const lotes: number[][] = [];
  for (let i = 0; i < ids.length; i += LOTE) lotes.push(ids.slice(i, i + LOTE));
  const respostas = await Promise.all(
    lotes.map((lote) => db.from("contas_pagar_receber").select("id, unidade_do_plano").in("id", lote)),
  );
  const linhas: { id: number; unidade_do_plano: string | null }[] = [];
  for (const { data, error } of respostas) {
    if (error) throw new Error(`unidade das contas: ${error.message}`);
    linhas.push(...((data ?? []) as { id: number; unidade_do_plano: string | null }[]));
  }
  return unidadesPorConta(linhas);
}

/**
 * O nome dos pacientes das contas (ADR-0011), só das que são de paciente: o resto fica fora do mapa. Nome vazio fica
 * como null. Em lotes, em paralelo. O assistente usa o mapa para esconder o nome (ADR-0007) e o envio ao Omie para
 * escrevê-lo na observação do título.
 */
export async function lerPacientesDasContas(db: SupabaseClient, ids: readonly number[]): Promise<Map<number, string | null>> {
  const lotes: number[][] = [];
  for (let i = 0; i < ids.length; i += 300) lotes.push(ids.slice(i, i + 300));
  const respostas = await Promise.all(
    lotes.map((lote) =>
      db.from("contas_pagar_receber").select("id, cliente_fornecedor").eq("tipo_cliente_fornecedor", "Paciente").in("id", lote),
    ),
  );
  const pacientes = new Map<number, string | null>();
  for (const { data, error } of respostas) {
    if (error) throw new Error(`pacientes das contas: ${error.message}`);
    for (const l of (data ?? []) as { id: number; cliente_fornecedor: string | null }[]) {
      pacientes.set(l.id, l.cliente_fornecedor?.trim() || null);
    }
  }
  return pacientes;
}

/**
 * O que o relatório do ProDoctor tem e a tabela não (issue 42): local, item com o sufixo da unidade, forma de
 * pagamento, conta corrente e documento. Lido em lotes pelo id; nunca o histórico nem o fornecedor.
 */
export async function lerDetalhesDasContas(db: SupabaseClient, ids: readonly number[]): Promise<Map<number, DetalheDaConta>> {
  const { data: unidades, error: e1 } = await db.from("unidades").select("id, nome");
  if (e1) throw new Error(`unidades: ${e1.message}`);
  const nomeDaUnidade = new Map(((unidades ?? []) as { id: number; nome: string }[]).map((u) => [u.id, u.nome]));
  type Linha = {
    id: number;
    codigo_local: string;
    unidade_id: number | null;
    nome_grupo_receita_despesa: string | null;
    forma_efetivacao: string | null;
    conta: string | null;
    numero_documento: string | null;
  };
  const detalhes = new Map<number, DetalheDaConta>();
  const LOTE = 300;
  for (let i = 0; i < ids.length; i += LOTE) {
    const { data, error } = await db
      .from("contas_pagar_receber")
      .select("id, codigo_local, unidade_id, nome_grupo_receita_despesa, forma_efetivacao, conta, numero_documento")
      .in("id", ids.slice(i, i + LOTE));
    if (error) throw new Error(`detalhes das contas: ${error.message}`);
    for (const l of (data ?? []) as Linha[]) {
      detalhes.set(l.id, {
        codigoLocal: l.codigo_local,
        local: (l.unidade_id !== null ? nomeDaUnidade.get(l.unidade_id) : undefined) ?? "",
        grupo: (l.nome_grupo_receita_despesa ?? "").trim(),
        forma: (l.forma_efetivacao ?? "").trim(),
        conta: (l.conta ?? "").trim(),
        documento: (l.numero_documento ?? "").trim(),
      });
    }
  }
  return detalhes;
}

/** A forma de pagamento de cada conta (`chaveDaForma`), para a coluna, o filtro e o aviso do Pix. Em lotes, em paralelo. */
export async function lerFormas(db: SupabaseClient, ids: readonly number[]): Promise<Map<number, string>> {
  const lotes: number[][] = [];
  for (let i = 0; i < ids.length; i += 500) lotes.push(ids.slice(i, i + 500));
  const respostas = await Promise.all(lotes.map((lote) => db.from("contas_pagar_receber").select("id, forma_efetivacao").in("id", lote)));
  const formas = new Map<number, string>();
  for (const { data, error } of respostas) {
    if (error) throw new Error(`formas de pagamento: ${error.message}`);
    for (const l of (data ?? []) as { id: number; forma_efetivacao: string | null }[]) formas.set(l.id, chaveDaForma(l.forma_efetivacao));
  }
  return formas;
}

/**
 * Se cada conta da tabela está pronta para o Omie (issue 25), pela regra do banco (`prontidao_omie`). Em lotes de
 * mil ids, em paralelo: o PostgREST corta a resposta em 1000 linhas.
 */
export async function lerProntidaoParaOmie(db: SupabaseClient, ids: readonly number[]): Promise<Map<number, ProntidaoDoBanco>> {
  const lotes: number[][] = [];
  for (let i = 0; i < ids.length; i += 1000) lotes.push(ids.slice(i, i + 1000));
  // O valor do título como texto exato: quem aprova confirma esse valor, e o banco compara (ADR-0004).
  const respostas = await Promise.all(
    lotes.map((lote) =>
      db
        .rpc("prontidao_omie_das_contas", { p_ids: lote })
        .select("id, app, fora, faltas, envio, chave, valor:valor::text, aprovacao, motivo, decidido_por, decidido_em, sem_favorecido"),
    ),
  );
  const porId = new Map<number, ProntidaoDoBanco>();
  for (const { data, error } of respostas) {
    if (error) throw new Error(`prontidão para o Omie: ${error.message}`);
    for (const l of (data ?? []) as unknown as ProntidaoDoBanco[]) porId.set(Number(l.id), l);
  }
  return porId;
}
