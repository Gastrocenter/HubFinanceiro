import { ROTULO_DA_ABA, type Mes } from "@/dominio/selecao";
import { chaveDoProfissional } from "@/medicos/ranking";

/**
 * O saldo do repasse entre meses (issue 44). Na Unimed o honorário vai direto ao médico e o lote é um desconto; quando o
 * desconto passa do que ele tem a receber, o débito fica para os meses seguintes, até haver repasse que o cubra. Só
 * débito é carregado: o que sobra a favor do médico é pago no próprio mês.
 *
 * O débito é de cada unidade (decisão de 17/12/2026, issue 27): Stella e Sabin são apps separados no Omie, e o débito de
 * uma só abate o repasse dela. A visão de todas as unidades é a soma das duas. A mesma conta está no banco, em
 * `repasse_mensal_por_unidade`, que forma o título do Omie.
 */

/** A parte de um título de repasse numa unidade, em centavos já arredondados (como em `partes_de_repasse`). */
export type TituloDoHistorico = {
  mes: Mes;
  profissional_id: number | null;
  nome: string;
  /** `stella`, `sabin` ou null (convênio sem unidade). */
  unidade: string | null;
  total_centavos: string;
};

export type MesDoDebito = { mes: Mes; unidade: string | null; doMes: bigint; debitoDepois: bigint };

export type SaldoDaUnidade = {
  unidade: string | null;
  /** Débito que veio dos meses anteriores: zero ou negativo. */
  anterior: bigint;
  /** A soma das partes do mês, com os descontos. */
  doMes: bigint;
  /** O que a clínica paga no mês, depois do débito: nunca negativo. É o título do Omie da unidade. */
  aPagar: bigint;
  /** Débito que passa para o mês seguinte: zero ou negativo. */
  paraOProximo: bigint;
  /**
   * De onde veio o débito anterior (issue 49): os meses desde que ele começou, cada um com a soma do mês e o débito que
   * ficou depois dele. O último `debitoDepois` é o `anterior`. Vazio quando não há débito anterior.
   */
  origem: MesDoDebito[];
};

/** O saldo do profissional: cada valor é a soma das unidades, e `porUnidade` traz cada uma. */
export type SaldoDoProfissional = Omit<SaldoDaUnidade, "unidade"> & { nome: string; porUnidade: SaldoDaUnidade[] };

/** O saldo de uma unidade em `mes`, a partir da soma de cada mês; null se não há parte no mês nem débito anterior. */
function saldoDaUnidade(unidade: string | null, meses: ReadonlyMap<Mes, bigint>, mes: Mes): SaldoDaUnidade | null {
  let anterior = 0n;
  let origem: MesDoDebito[] = [];
  for (const m of [...meses.keys()].filter((m) => m < mes).sort()) {
    const saldo = anterior + meses.get(m)!;
    anterior = saldo < 0n ? saldo : 0n;
    origem = anterior < 0n ? [...origem, { mes: m, unidade, doMes: meses.get(m)!, debitoDepois: anterior }] : [];
  }
  if (!meses.has(mes) && anterior === 0n) return null;
  const doMes = meses.get(mes) ?? 0n;
  const saldo = anterior + doMes;
  return { unidade, anterior, doMes, aPagar: saldo > 0n ? saldo : 0n, paraOProximo: saldo < 0n ? saldo : 0n, origem };
}

/** O saldo de cada profissional em `mes`: quem tem parte no mês ou débito anterior. A chave é `chaveDoProfissional`. */
export function saldosDoMes(titulos: readonly TituloDoHistorico[], mes: Mes): Map<string, SaldoDoProfissional> {
  const porProfissional = new Map<string, { nome: string; unidades: Map<string | null, Map<Mes, bigint>> }>();
  for (const t of titulos) {
    if (t.mes > mes) continue;
    const chave = chaveDoProfissional(t.profissional_id, t.nome);
    const p = porProfissional.get(chave) ?? { nome: t.nome, unidades: new Map<string | null, Map<Mes, bigint>>() };
    const meses = p.unidades.get(t.unidade) ?? new Map<Mes, bigint>();
    meses.set(t.mes, (meses.get(t.mes) ?? 0n) + BigInt(t.total_centavos));
    p.unidades.set(t.unidade, meses);
    porProfissional.set(chave, p);
  }
  const saldos = new Map<string, SaldoDoProfissional>();
  for (const [chave, { nome, unidades }] of porProfissional) {
    const porUnidade = [...unidades]
      .map(([unidade, meses]) => saldoDaUnidade(unidade, meses, mes))
      .filter((s): s is SaldoDaUnidade => s !== null)
      .sort((a, b) => (a.unidade === null ? 1 : b.unidade === null ? -1 : a.unidade.localeCompare(b.unidade)));
    if (porUnidade.length === 0) continue;
    saldos.set(chave, {
      nome,
      anterior: somar(porUnidade.map((u) => u.anterior)),
      doMes: somar(porUnidade.map((u) => u.doMes)),
      aPagar: somar(porUnidade.map((u) => u.aPagar)),
      paraOProximo: somar(porUnidade.map((u) => u.paraOProximo)),
      origem: porUnidade.flatMap((u) => u.origem).sort((a, b) => a.mes.localeCompare(b.mes)),
      porUnidade,
    });
  }
  return saldos;
}

/** O nome da unidade no extrato: o convênio sem unidade tem saldo à parte, e o título dele fica bloqueado no Omie. */
export const rotuloDaUnidade = (u: string | null) => (u === "stella" || u === "sabin" ? ROTULO_DA_ABA[u] : "Sem unidade");

/** As unidades com débito para o próximo mês, para dizer na linha de onde ele é. */
export const unidadesComDebito = (s: SaldoDoProfissional) =>
  s.porUnidade.filter((u) => u.paraOProximo < 0n).map((u) => rotuloDaUnidade(u.unidade)).join(" e ");

const somar = (valores: bigint[]) => valores.reduce((s, v) => s + v, 0n);

export const totalAPagar = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.aPagar));
export const totalAnterior = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.anterior));
export const totalParaOProximo = (s: ReadonlyMap<string, SaldoDoProfissional>) => somar([...s.values()].map((x) => x.paraOProximo));
