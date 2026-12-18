import { comFiltros, lerFiltros } from "@/contas/filtros";
import { periodoDoMes } from "@/contas/periodo";
import type { Natureza } from "@/contas/consultar-contas";
import type { Selecao } from "@/dominio/selecao";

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
