import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import type { TotaisDeContas } from "./consultar-contas";
import type { SituacaoDoFiltro } from "./filtros";
import { situacaoDaLinha } from "./visao-do-mes";

/** Os quatro números do resumo: o total, pago/recebido, a vencer e vencido, com as quantidades de cada grupo. */
export type ResumoDeContas = {
  total: ValorExato;
  efetivado: ValorExato;
  aVencer: ValorExato;
  vencido: ValorExato;
  contas: number;
  contasEfetivadas: number;
  contasAVencer: number;
  contasVencidas: number;
};

/**
 * O resumo do filtro atual (30/12/2026): os valores vêm do banco (`totais_contas_filtradas`), como os da tabela.
 * `em_aberto` inclui as vencidas, então "a vencer" é o em aberto menos o vencido; o total do mês é pago/recebido mais
 * o em aberto, sem contar duas vezes. As quantidades saem das linhas do mesmo filtro.
 */
export function resumoDoPeriodo(
  totais: TotaisDeContas,
  linhas: readonly { situacao: string; vencida: boolean }[],
): ResumoDeContas {
  const contagem: Record<SituacaoDoFiltro, number> = { efetivada: 0, aberta: 0, vencida: 0 };
  for (const l of linhas) contagem[situacaoDaLinha(l)]++;
  const aVencer = somarValores([totais.em_aberto, negarValor(totais.vencido)]);
  return {
    total: somarValores([totais.efetivado, totais.em_aberto]),
    efetivado: totais.efetivado,
    aVencer,
    vencido: totais.vencido,
    contas: totais.contas,
    contasEfetivadas: contagem.efetivada,
    contasAVencer: contagem.aberta,
    contasVencidas: contagem.vencida,
  };
}

/**
 * O mesmo resumo quando há um status escolhido no filtro: aí a tabela mostra só as linhas daquele status no Omie, que
 * o banco não soma sozinho. Igual a `somarPorEtapa` (exceção registrada em CODING_STANDARDS.md), soma em `somarValores`.
 */
export function resumoDasContas(
  contas: readonly { valor: ValorExato; situacao: SituacaoDoFiltro }[],
): ResumoDeContas {
  const valores: Record<SituacaoDoFiltro, ValorExato[]> = { efetivada: [], aberta: [], vencida: [] };
  for (const c of contas) valores[c.situacao].push(c.valor);
  const efetivado = somarValores(valores.efetivada);
  const aVencer = somarValores(valores.aberta);
  const vencido = somarValores(valores.vencida);
  return {
    total: somarValores([efetivado, aVencer, vencido]),
    efetivado,
    aVencer,
    vencido,
    contas: contas.length,
    contasEfetivadas: valores.efetivada.length,
    contasAVencer: valores.aberta.length,
    contasVencidas: valores.vencida.length,
  };
}
