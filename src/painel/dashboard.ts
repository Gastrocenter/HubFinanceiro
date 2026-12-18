import type { Resultado } from "@/contas/resultado";
import { somarValores, type ValorExato } from "@/dominio/valor";
import { COLUNAS, type Cartao, type Quadro, type TipoDeAcao } from "./acoes";

/**
 * Peças do painel no formato do dashboard do finora: saudação, receitas e despesas do mês e a faixa
 * "Precisa de atenção". Tudo sai das mesmas leituras do resultado e do quadro de ações; nada muda no ProDoctor.
 */

/** "Bom dia" até 11h, "Boa tarde" até 17h, "Boa noite" no resto (hora de São Paulo, 0–23). */
export function saudacao(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/** Receitas e despesas do mês: o já efetivado mais o que ainda vence nele. O vencido em aberto fica de fora (é risco). */
export function totaisDoMes(r: Pick<Resultado, "recebido" | "aReceber" | "pago" | "aPagar">): { receitas: ValorExato; despesas: ValorExato } {
  return { receitas: somarValores([r.recebido, r.aReceber]), despesas: somarValores([r.pago, r.aPagar]) };
}

/** Cor do botão na caixa "Atenção", como no finora: a pagar em rosa, a receber em claro, o resto em escuro. */
export type TomDeAtencao = "rosa" | "claro" | "escuro";

const TOM: Record<TipoDeAcao, TomDeAtencao> = {
  contas_pagar: "rosa",
  contas_receber: "claro",
  repasse: "escuro",
  pendencias: "escuro",
  sem_categoria: "escuro",
  sincronizacoes: "escuro",
};

export type ItemDeAtencao = Cartao & { tom: TomDeAtencao };

/** O que pede ação no quadro (vencido, vence hoje, esta semana), nessa ordem. O "em dia" não entra. */
export function atencaoDoDia(quadro: Quadro): ItemDeAtencao[] {
  return COLUNAS.filter((c) => c !== "em_dia").flatMap((coluna) => quadro[coluna].map((c) => ({ ...c, tom: TOM[c.tipo] })));
}
