import type { Resultado } from "@/contas/resultado";
import { somarValores, type ValorExato } from "@/dominio/valor";

/** Peças do Dashboard: a saudação e as receitas e despesas do mês, das mesmas leituras do resultado. */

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
