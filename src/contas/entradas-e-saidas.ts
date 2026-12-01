import { somarMeses, type Mes } from "@/dominio/selecao";
import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import type { Natureza } from "./consultar-contas";

/** Unidade da conta pela raiz do plano (`unidade_do_plano`): Stella (1 e 3), Sabin (2) ou caixa (o resto). */
export type UnidadeDaConta = "stella" | "sabin" | "caixa";

/** Uma linha de `realizado_por_mes`: o realizado operacional de um mês, numa unidade e natureza, somado no banco. */
export type RealizadoDoMes = { mes: Mes; unidade: UnidadeDaConta; natureza: Natureza; total: ValorExato };

export type PontoDoMes = {
  mes: Mes;
  entradas: ValorExato;
  saidas: ValorExato;
  /** Entradas − saídas: o resultado realizado do mês (issue 16). */
  resultado: ValorExato;
  porUnidade: Record<UnidadeDaConta, { entradas: ValorExato; saidas: ValorExato }>;
};

const UNIDADES: UnidadeDaConta[] = ["stella", "sabin", "caixa"];

/** Os `quantos` meses até `ate`, do mais velho ao mais novo. */
export function mesesAte(ate: Mes, quantos: number): Mes[] {
  return Array.from({ length: quantos }, (_, i) => somarMeses(ate, i - quantos + 1));
}

/**
 * Entradas × saídas por mês (issue 17), um ponto por mês pedido (mês sem contas fica em zero). As linhas já vêm somadas
 * exato do banco, com as exclusões do resultado; aqui só se juntam as unidades (somarValores, exceção em CODING_STANDARDS).
 */
export function montarEntradasESaidas(linhas: readonly RealizadoDoMes[], meses: readonly Mes[]): PontoDoMes[] {
  return meses.map((mes) => {
    const doMes = linhas.filter((l) => l.mes === mes);
    const soma = (natureza: Natureza, unidade?: UnidadeDaConta) =>
      somarValores(doMes.filter((l) => l.natureza === natureza && (unidade === undefined || l.unidade === unidade)).map((l) => l.total));
    const entradas = soma("receber");
    const saidas = soma("pagar");
    return {
      mes,
      entradas,
      saidas,
      resultado: somarValores([entradas, negarValor(saidas)]),
      porUnidade: Object.fromEntries(
        UNIDADES.map((u) => [u, { entradas: soma("receber", u), saidas: soma("pagar", u) }]),
      ) as PontoDoMes["porUnidade"],
    };
  });
}
