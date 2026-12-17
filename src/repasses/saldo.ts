import type { Mes } from "@/dominio/selecao";
import { chaveDoProfissional } from "@/medicos/ranking";

/**
 * O saldo do repasse entre meses (issue 44). Na Unimed o honorário vai direto ao médico e o lote é um desconto; quando o
 * desconto passa do que ele tem a receber, o débito fica para os meses seguintes, até haver repasse que o cubra. Só
 * débito é carregado: o que sobra a favor do médico é pago no próprio mês. O acerto é um só por médico, somando as
 * unidades, como na planilha de fechamento da clínica.
 */

/** Um título de repasse de qualquer mês, em centavos já arredondados (como em `resumo_repasses`). */
export type TituloDoHistorico = { mes: Mes; profissional_id: number | null; nome: string; total_centavos: string };

export type SaldoDoProfissional = {
  nome: string;
  /** Débito que veio dos meses anteriores: zero ou negativo. */
  anterior: bigint;
  /** A soma dos títulos do mês, com os descontos. */
  doMes: bigint;
  /** O que a clínica paga no mês, depois do débito: nunca negativo. */
  aPagar: bigint;
  /** Débito que passa para o mês seguinte: zero ou negativo. */
  paraOProximo: bigint;
  /**
   * De onde veio o débito anterior (issue 49): os meses desde que ele começou, cada um com a soma dos títulos e o débito
   * que ficou depois dele. O último `debitoDepois` é o `anterior`. Vazio quando não há débito anterior.
   */
  origem: MesDoDebito[];
};

export type MesDoDebito = { mes: Mes; doMes: bigint; debitoDepois: bigint };

/** O saldo de cada profissional em `mes`: quem tem título no mês ou débito anterior. A chave é `chaveDoProfissional`. */
export function saldosDoMes(titulos: readonly TituloDoHistorico[], mes: Mes): Map<string, SaldoDoProfissional> {
  const porProfissional = new Map<string, { nome: string; meses: Map<Mes, bigint> }>();
  for (const t of titulos) {
    if (t.mes > mes) continue;
    const chave = chaveDoProfissional(t.profissional_id, t.nome);
    const p = porProfissional.get(chave) ?? { nome: t.nome, meses: new Map<Mes, bigint>() };
    p.meses.set(t.mes, (p.meses.get(t.mes) ?? 0n) + BigInt(t.total_centavos));
    porProfissional.set(chave, p);
  }
  const saldos = new Map<string, SaldoDoProfissional>();
  for (const [chave, { nome, meses }] of porProfissional) {
    let anterior = 0n;
    let origem: MesDoDebito[] = [];
    for (const m of [...meses.keys()].filter((m) => m < mes).sort()) {
      const saldo = anterior + meses.get(m)!;
      anterior = saldo < 0n ? saldo : 0n;
      origem = anterior < 0n ? [...origem, { mes: m, doMes: meses.get(m)!, debitoDepois: anterior }] : [];
    }
    if (!meses.has(mes) && anterior === 0n) continue;
    const doMes = meses.get(mes) ?? 0n;
    const saldo = anterior + doMes;
    saldos.set(chave, { nome, anterior, doMes, aPagar: saldo > 0n ? saldo : 0n, paraOProximo: saldo < 0n ? saldo : 0n, origem });
  }
  return saldos;
}

const somar = (valores: bigint[]) => valores.reduce((s, v) => s + v, 0n);

export const totalAPagar = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.aPagar));
export const totalAnterior = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.anterior));
export const totalParaOProximo = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.paraOProximo));
