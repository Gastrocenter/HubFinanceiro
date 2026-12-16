import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { somarValores } from "@/dominio/valor";
import { centavosParaPlanilha, valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import type { SaldoDoProfissional } from "./saldo";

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

/** Linha de `demonstrativo_de_repasse`. */
export type LinhaDoDemonstrativo = {
  numero_repasse: string;
  data_repasse: string | null;
  data: string | null;
  procedimento: string;
  convenio: string;
  funcao: string | null;
  base_bruta: string;
  imposto: string;
  valor_repassado: string;
};

export type Extrato = { lotes: { lote: string; dataRepasse: string | null; linhas: LinhaDoDemonstrativo[]; total: bigint }[]; total: bigint };

/**
 * Os procedimentos de um profissional no mês, por lote. Cada lote fecha com o seu total arredondado uma vez (como o
 * título), e o total é a soma dos títulos: o líquido do mês dele na tabela. A tela e o CSV saem daqui.
 */
export function montarExtrato(linhas: readonly LinhaDoDemonstrativo[]): Extrato {
  const porLote = new Map<string, LinhaDoDemonstrativo[]>();
  for (const l of linhas) {
    const doLote = porLote.get(l.numero_repasse);
    if (doLote) doLote.push(l);
    else porLote.set(l.numero_repasse, [l]);
  }
  const lotes = [...porLote].map(([lote, doLote]) => ({
    lote,
    dataRepasse: doLote[0].data_repasse,
    linhas: doLote,
    total: arredondarParaCentavos(somarValores(doLote.map((l) => l.valor_repassado))),
  }));
  return { lotes, total: lotes.reduce((soma, l) => soma + l.total, 0n) };
}

/** O demonstrativo de um profissional no mês em planilha, sem paciente: o mesmo extrato da tela. */
export function planilhaDoDemonstrativo(linhas: readonly LinhaDoDemonstrativo[]): Planilha {
  const colunas = ["Lote", "Data do repasse", "Data do atendimento", "Procedimento", "Convênio", "Função", "Base bruta", "Imposto", "Repassado"];
  const saida: string[][] = [];
  const extrato = montarExtrato(linhas);
  for (const { lote, linhas: doLote, total } of extrato.lotes) {
    for (const l of doLote) {
      saida.push([
        lote,
        formatarData(l.data_repasse),
        formatarData(l.data),
        l.procedimento,
        l.convenio,
        l.funcao ?? "",
        valorParaPlanilha(l.base_bruta),
        valorParaPlanilha(l.imposto),
        valorParaPlanilha(l.valor_repassado),
      ]);
    }
    saida.push([`Total do lote ${lote}`, "", "", "", "", "", "", "", centavosParaPlanilha(total)]);
  }
  saida.push(["Total", "", "", "", "", "", "", "", centavosParaPlanilha(extrato.total)]);
  return { colunas, linhas: saida };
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
      "Profissional", "Títulos", "Procedimentos", "A repassar", "A descontar", "Líquido do mês", "Débito anterior", "Valor a pagar",
      "Débito para o próximo mês", "Situação",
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
      l.situacao === null ? "" : l.situacao === "parcial" ? "Parcial" : ROTULO_DA_SITUACAO[l.situacao],
    ]),
  };
}
