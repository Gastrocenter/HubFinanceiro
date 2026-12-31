import { mesDe, somarMeses, type Aba, type Mes } from "@/dominio/selecao";
import { somarValores, type ValorExato } from "@/dominio/valor";
import { comFiltros, lerFiltros, type FiltrosDeContas, type SituacaoDoFiltro } from "./filtros";
import { periodoDoMes } from "./periodo";
import type { Natureza } from "./consultar-contas";

/**
 * Peças que levam à tela de contas (issue 30): o filtro de um bloco do mês, os vencidos por mês (relatórios) e o link
 * de uma conta. Cada número sai de um filtro da tela de contas e o link abre esse mesmo filtro, então o número e a tabela
 * somam igual. A tela de contas abre na fila de trabalho (`fila-de-trabalho.ts`), sem os blocos (22/12/2026).
 */

/** O filtro de um bloco: o mês inteiro pelo vencimento, numa situação, sem categoria nem fornecedor. */
export function filtroDoBloco(f: FiltrosDeContas, situacoes: SituacaoDoFiltro[], mes: Mes = f.mes): FiltrosDeContas {
  return {
    ...f,
    mes,
    comparar: mes === f.mes ? f.comparar : somarMeses(mes, -1),
    ...periodoDoMes(mes),
    tipoDeData: "vencimento",
    situacoes,
    categorias: [],
    fornecedor: null,
  };
}

/** O link da tabela com exatamente o filtro do bloco. */
export const linkDoBloco = (caminho: string, filtro: FiltrosDeContas, hoje: string) => comFiltros(caminho, filtro, {}, hoje);

export type ContaComVencimento = { natureza: Natureza; vencimento: string; valor: ValorExato };
export type VencidosDoMes = { mes: Mes; contas: number; total: ValorExato };

/**
 * As contas em aberto que venceram antes de hoje, somadas por mês de vencimento (o mais recente primeiro). A tela de
 * contas filtra um mês por vez: cada mês vira um link, e os meses juntos somam o vencido de todos os meses.
 */
export function vencidosPorMes(contas: readonly ContaComVencimento[], natureza: Natureza, hoje: string): VencidosDoMes[] {
  const porMes = new Map<Mes, ValorExato[]>();
  for (const c of contas) {
    if (c.natureza !== natureza || c.vencimento >= hoje) continue;
    const mes = mesDe(c.vencimento);
    porMes.set(mes, [...(porMes.get(mes) ?? []), c.valor]);
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mes, valores]) => ({ mes, contas: valores.length, total: somarValores(valores) }));
}

/**
 * O link de uma conta: a tela de contas no mês do vencimento, naquele dia, na situação dela e do mesmo fornecedor. É o
 * link dos próximos vencimentos do painel, do DRE, dos convênios e da agenda.
 */
export function linkDaConta(
  c: { natureza: Natureza; vencimento: string; fornecedor: string | null },
  situacao: SituacaoDoFiltro,
  aba: Aba,
  hoje: string,
): string {
  const mes = mesDe(c.vencimento);
  return comFiltros(
    `/contas/${c.natureza}`,
    { ...lerFiltros({}, hoje), aba },
    { mes, comparar: somarMeses(mes, -1), de: c.vencimento, ate: c.vencimento, situacoes: [situacao], fornecedor: c.fornecedor },
    hoje,
  );
}

/** A situação de uma linha de `listar_contas` como no filtro: paga ou recebida, vencida ou em aberto. */
export const situacaoDaLinha = (l: { situacao: string; vencida: boolean }): SituacaoDoFiltro =>
  l.situacao === "PAGA" || l.situacao === "RECEBIDA" ? "efetivada" : l.vencida ? "vencida" : "aberta";

/**
 * A situação que o resumo deve destacar. A fila de trabalho já é um recorte de situação (`vencidas` ou `vencem`);
 * fora dela, só destaca quando há exatamente uma situação no filtro.
 */
export function situacaoAtivaNoResumo(f: FiltrosDeContas): SituacaoDoFiltro | null {
  if (f.fila === "vencidas") return "vencida";
  if (f.fila === "vencem") return "aberta";
  return f.situacoes.length === 1 ? f.situacoes[0] : null;
}

/**
 * Link de uma fatia/cartão do resumo: liga a situação correspondente mantendo os outros filtros atuais; se ela já é a
 * única situação ligada, tira o filtro. Na fila de trabalho, o cartão correspondente já é a própria fila: o link repete
 * o endereço para não trocar o recorte de todos os meses pelo mês corrente.
 */
export function linkDoResumo(
  caminho: string,
  f: FiltrosDeContas,
  situacao: SituacaoDoFiltro,
  hoje: string,
): string {
  const jaEhAFila = (f.fila === "vencidas" && situacao === "vencida") || (f.fila === "vencem" && situacao === "aberta");
  if (jaEhAFila) return comFiltros(caminho, f, {}, hoje);
  const ativa = situacaoAtivaNoResumo(f) === situacao;
  return comFiltros(caminho, f, { situacoes: ativa ? [] : [situacao] }, hoje);
}
