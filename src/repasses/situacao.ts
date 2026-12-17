import { centavosParaPlanilha, type Planilha } from "@/omie/planilhas";
import { rotuloDaUnidade, type SaldoDoProfissional } from "./saldo";

/**
 * Situação dos títulos de repasse (issue 37), pela conta a pagar ligada ao lote (`num_repasse`). A conta é somada por
 * lote, porque uma conta pode pagar o lote inteiro: lote com todas as contas pagas → título pago; com alguma conta em
 * aberto → a pagar; sem conta → sem conta. O título negativo é desconto (Unimed, issue 44): não há conta a pagar por ele.
 * Cada título entra numa situação só, então pago + a pagar + sem conta + desconto = líquido do mês.
 */

export type SituacaoDoRepasse = "pago" | "a_pagar" | "sem_conta" | "desconto";

export const ROTULO_DA_SITUACAO: Record<SituacaoDoRepasse, string> = {
  pago: "Pago",
  a_pagar: "A pagar",
  sem_conta: "Sem conta",
  desconto: "A descontar",
};

/** Linha 'titulo' de `resumo_repasses`. */
export type TituloDeRepasse = {
  numero_repasse: string | null;
  data_repasse: string | null;
  profissional_id: number | null;
  nome: string;
  linhas: number;
  total_centavos: string;
};

/** Linha de `contas_dos_lotes`. */
export type ContasDoLote = { num_repasse: string; contas: number; pagas: number; ultima_efetivacao: string | null };

export function situacaoDoLote(lote: ContasDoLote | undefined): SituacaoDoRepasse {
  if (!lote || lote.contas === 0) return "sem_conta";
  return lote.pagas === lote.contas ? "pago" : "a_pagar";
}

export type TituloComSituacao = TituloDeRepasse & { situacao: SituacaoDoRepasse; pagoEm: string | null };

export function comSituacao(titulos: readonly TituloDeRepasse[], lotes: readonly ContasDoLote[]): TituloComSituacao[] {
  const porLote = new Map(lotes.map((l) => [l.num_repasse, l]));
  return titulos.map((t) => {
    const lote = t.numero_repasse ? porLote.get(t.numero_repasse.trim()) : undefined;
    const situacao = BigInt(t.total_centavos) < 0n ? "desconto" : situacaoDoLote(lote);
    return { ...t, situacao, pagoEm: situacao === "pago" ? (lote?.ultima_efetivacao ?? null) : null };
  });
}

export type TotaisPorSituacao = Record<SituacaoDoRepasse | "liquido", bigint>;

export function totaisPorSituacao(titulos: readonly TituloComSituacao[]): TotaisPorSituacao {
  const t: TotaisPorSituacao = { liquido: 0n, pago: 0n, a_pagar: 0n, sem_conta: 0n, desconto: 0n };
  for (const x of titulos) {
    const c = BigInt(x.total_centavos);
    t.liquido += c;
    t[x.situacao] += c;
  }
  return t;
}

/** O que o profissional tem a receber e a descontar no mês, pelo sinal dos títulos dele. */
export function aRepassarEDescontar(titulos: readonly TituloComSituacao[]): { aRepassar: bigint; desconto: bigint } {
  const t = totaisPorSituacao(titulos);
  return { aRepassar: t.liquido - t.desconto, desconto: t.desconto };
}

/**
 * A situação de um profissional no mês: a dos títulos a receber dele, ou "parcial" quando estão em situações
 * diferentes. O desconto só aparece quando é tudo o que ele tem.
 */
export function situacaoDoProfissional(titulos: readonly TituloComSituacao[]): SituacaoDoRepasse | "parcial" | null {
  const aReceber = titulos.filter((t) => t.situacao !== "desconto");
  if (aReceber.length === 0) return titulos.length === 0 ? null : "desconto";
  const s = new Set(aReceber.map((t) => t.situacao));
  return s.size === 1 ? [...s][0] : "parcial";
}

export type RepasseDoProfissionalNoMes = {
  nome: string;
  titulos: number;
  linhas: number;
  aRepassar: bigint;
  desconto: bigint;
  /** O saldo entre meses; `null` numa aba de unidade, porque o acerto com o médico é um só. */
  saldo: SaldoDoProfissional | null;
  situacao: SituacaoDoRepasse | "parcial" | null;
};

export function planilhaDosRepasses(linhas: readonly RepasseDoProfissionalNoMes[]): Planilha {
  return {
    colunas: [
      "Profissional", "Títulos", "Procedimentos", "Repasse do mês", "Desconto Unimed", "Líquido do mês", "Débito anterior", "Valor a pagar",
      "Fica para o próximo mês", "Unidade do débito", "Situação",
    ],
    linhas: linhas.map((l) => [
      l.nome,
      String(l.titulos),
      String(l.linhas),
      centavosParaPlanilha(l.aRepassar),
      centavosParaPlanilha(l.desconto),
      centavosParaPlanilha(l.aRepassar + l.desconto),
      l.saldo ? centavosParaPlanilha(l.saldo.anterior) : "",
      l.saldo ? centavosParaPlanilha(l.saldo.aPagar) : "",
      l.saldo ? centavosParaPlanilha(l.saldo.paraOProximo) : "",
      // Cada unidade é uma empresa: o débito de uma não abate a outra.
      (l.saldo?.porUnidade ?? [])
        .filter((u) => u.anterior !== 0n || u.paraOProximo !== 0n)
        .map((u) => rotuloDaUnidade(u.unidade))
        .join(", "),
      l.situacao === null ? "" : l.situacao === "parcial" ? "Parcial" : ROTULO_DA_SITUACAO[l.situacao],
    ]),
  };
}
