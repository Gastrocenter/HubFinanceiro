import { somarValores, type ValorExato } from "@/dominio/valor";
import type { Natureza } from "@/contas/consultar-contas";
import { vencidosPorMes, type ContaComVencimento, type VencidosDoMes } from "@/contas/visao-do-mes";

/**
 * Atraso por idade (issue 34): as contas vencidas em aberto em faixas de dias, contados de hoje (São Paulo). Lê as
 * mesmas contas em aberto do painel, então as faixas somam o vencido em aberto dele. A tela de contas mostra um mês por
 * vez: cada faixa leva os meses dela, cada um com o seu link.
 */

export const FAIXAS = [
  { chave: "1-30", rotulo: "1 a 30 dias", de: 1, ate: 30 },
  { chave: "31-60", rotulo: "31 a 60 dias", de: 31, ate: 60 },
  { chave: "61-90", rotulo: "61 a 90 dias", de: 61, ate: 90 },
  { chave: "90+", rotulo: "Mais de 90 dias", de: 91, ate: Number.POSITIVE_INFINITY },
] as const;

export type FaixaDeAtraso = { chave: string; rotulo: string; contas: number; total: ValorExato; meses: VencidosDoMes[] };

/** Dias de calendário de `de` até `ate`, em UTC para não sofrer fuso. */
export const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

export function atrasoPorIdade(contas: readonly ContaComVencimento[], natureza: Natureza, hoje: string): FaixaDeAtraso[] {
  const vencidas = contas.filter((c) => c.natureza === natureza && c.vencimento < hoje);
  return FAIXAS.map((f) => {
    const naFaixa = vencidas.filter((c) => {
      const dias = diasEntre(c.vencimento, hoje);
      return dias >= f.de && dias <= f.ate;
    });
    return {
      chave: f.chave,
      rotulo: f.rotulo,
      contas: naFaixa.length,
      total: somarValores(naFaixa.map((c) => c.valor)),
      meses: vencidosPorMes(naFaixa, natureza, hoje),
    };
  });
}
