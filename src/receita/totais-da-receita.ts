import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import type { ValorExato } from "@/dominio/valor";

/** Uma linha do `resumo_receita` (issue 13): o total, uma unidade do convênio ou um profissional. */
export type LinhaDoResumoDeReceita = {
  agrupamento: string;
  nome: string;
  linhas: number;
  bruto: string | null;
  glosa: string | null;
  liquido: string | null;
};

/** Líquido de cada unidade do convênio. As três dividem a mesma base no banco, então somam o total da aba Todas. */
export type ReceitaPorUnidade = { stella: ValorExato; sabin: ValorExato; semUnidade: ValorExato };

export type TotaisDaReceita = {
  mes: string;
  bruto: ValorExato;
  glosa: ValorExato;
  liquido: ValorExato;
  procedimentos: number;
  porUnidade: ReceitaPorUnidade;
};

/** Como o `resumo_receita` chama o convênio sem unidade (issue 13). */
export const ROTULO_SEM_UNIDADE = "Sem unidade";

/** O nome que o `resumo_receita` dá a cada grupo de unidade. */
const UNIDADE_PELO_NOME: Record<string, keyof ReceitaPorUnidade> = {
  [ROTULO_DA_ABA.stella]: "stella",
  [ROTULO_DA_ABA.sabin]: "sabin",
  [ROTULO_SEM_UNIDADE]: "semUnidade",
};

/**
 * Os totais de um mês a partir das linhas do `resumo_receita`, sem somar nada aqui (ADR-0004): a linha "total" e o
 * líquido de cada unidade vêm prontos do banco. O que não aparece (mês ou unidade sem procedimento) é zero.
 */
export function totaisDaReceita(mes: string, linhas: LinhaDoResumoDeReceita[]): TotaisDaReceita {
  const total = linhas.find((l) => l.agrupamento === "total");
  const porUnidade: ReceitaPorUnidade = { stella: "0", sabin: "0", semUnidade: "0" };
  for (const l of linhas) {
    const unidade = l.agrupamento === "unidade" ? UNIDADE_PELO_NOME[l.nome] : undefined;
    if (unidade) porUnidade[unidade] = l.liquido ?? "0";
  }
  return {
    mes,
    bruto: total?.bruto ?? "0",
    glosa: total?.glosa ?? "0",
    liquido: total?.liquido ?? "0",
    procedimentos: total?.linhas ?? 0,
    porUnidade,
  };
}

/** O líquido em centavos para comparar meses; mês sem procedimento não tem com o que comparar (`null`). */
export const liquidoEmCentavos = (t: TotaisDaReceita) => (t.procedimentos === 0 ? null : arredondarParaCentavos(t.liquido));
