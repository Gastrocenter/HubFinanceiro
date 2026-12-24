import { comFiltros, lerFiltros } from "@/contas/filtros";
import { periodoDoMes } from "@/contas/periodo";
import type { Natureza } from "@/contas/consultar-contas";
import { levarSelecao, type Selecao } from "@/dominio/selecao";
import type { Regime } from "@/dre/dre";

/**
 * A tela de contas com o realizado de categorias no mês e na aba da seleção: pagas (ou recebidas) pela data de
 * efetivação, como o resultado do painel (issue 11, D-7). Sem categorias, a natureza inteira.
 */
export function linkDoRealizado(natureza: Natureza, selecao: Selecao, categorias: string[], hoje: string): string {
  return comFiltros(
    `/contas/${natureza}`,
    lerFiltros({}, hoje),
    { ...selecao, ...periodoDoMes(selecao.mes), tipoDeData: "efetivacao", situacoes: ["efetivada"], categorias },
    hoje,
  );
}

/** O Dashboard com outro indicador em foco, já rolado até ele: o mês, a comparação e a aba ficam. */
export function linkDoIndicador(query: string, chave: string): string {
  const q = new URLSearchParams(query);
  q.set("indicador", chave);
  return `/dashboard?${q.toString()}#indicadores`;
}

/** Contas em aberto da natureza que vencem no mês da seleção (o "a pagar" e o "a receber" do resultado). */
export function linkDoAbertoNoMes(natureza: Natureza, selecao: Selecao, hoje: string): string {
  return comFiltros(`/contas/${natureza}`, lerFiltros({}, hoje), { ...selecao, ...periodoDoMes(selecao.mes), situacoes: ["aberta"] }, hoje);
}

/** As contas vencidas da natureza, de todos os meses (o recorte "vencidas" da fila de trabalho). */
export function linkDasVencidas(natureza: Natureza, selecao: Selecao, hoje: string): string {
  return comFiltros(`/contas/${natureza}`, lerFiltros({}, hoje), { ...selecao, fila: "vencidas" }, hoje);
}

/** O DRE com a seleção do Dashboard e, na competência, o mesmo regime (issue 50). */
export function linkDoDre(query: string, regime: Regime): string {
  return levarSelecao(regime === "competencia" ? "/dre?regime=competencia" : "/dre", query);
}
