import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import { centavosParaPlanilha, valorParaPlanilha, type Planilha } from "@/omie/planilhas";

/**
 * O extrato do repasse de um profissional no mês (issue 49), para o financeiro conferir e para o médico receber. Sem
 * paciente (ADR-0005). Os valores de cada linha são os do ProDoctor; aqui só se explica como eles se compõem.
 */

/** Linha de `demonstrativo_de_repasse`. */
export type LinhaDoDemonstrativo = {
  numero_repasse: string;
  data_repasse: string | null;
  data: string | null;
  procedimento: string;
  convenio: string;
  funcao: string | null;
  base_bruta: ValorExato;
  imposto: ValorExato;
  valor_repassado: ValorExato;
  parte_medico: ValorExato;
  parte_clinica: ValorExato;
  glosa: ValorExato;
  recuperado: ValorExato;
};

export type LinhaDoExtrato = LinhaDoDemonstrativo & {
  /**
   * O médico recebeu direto do convênio e o acerto é a devolução da parte da clínica (Unimed, issue 44). Vem do dado,
   * não do nome: o acerto (`valor_repassado`) difere da parte do médico.
   */
  recebidoDireto: boolean;
  /**
   * Taxa administrativa: o que sobra de valor − imposto − parte do médico (e − parte da clínica, quando o médico recebeu
   * direto). O ProDoctor não tem campo para ela; o nome é provisório até a reunião de 17/12/2026 (docs/convenios).
   * Negativa quando o médico recebe mais que valor − imposto.
   */
  taxa: ValorExato;
  /** O mês do atendimento, quando é anterior ao mês do repasse ("2025-08"). */
  atendimentoDe: string | null;
};

export type GrupoDoExtrato = {
  convenio: string;
  linhas: LinhaDoExtrato[];
  /** Somas do grupo, cada uma arredondada uma vez (centavos). */
  valor: bigint;
  imposto: bigint;
  taxa: bigint;
  parteMedico: bigint;
  parteClinica: bigint;
  /** A parte da clínica só das linhas em que o médico recebeu direto: o que ele devolve. */
  devolvido: bigint;
  noAcerto: bigint;
};

export type LoteDoExtrato = { lote: string; dataRepasse: string | null; total: bigint };

export type Extrato = {
  convenios: GrupoDoExtrato[];
  /** Os lotes do ProDoctor: cada um é um título, arredondado uma vez. A soma deles é o líquido do mês. */
  lotes: LoteDoExtrato[];
  total: bigint;
  /** Procedimentos de atendimentos anteriores ao mês do repasse. */
  antigos: number;
  glosados: number;
};

const centavos = (valores: readonly ValorExato[]) => arredondarParaCentavos(somarValores(valores));
const subtrair = (de: ValorExato, ...partes: ValorExato[]) => somarValores([de, ...partes.map(negarValor)]);

export function explicarLinha(l: LinhaDoDemonstrativo, mes: string): LinhaDoExtrato {
  const recebidoDireto = arredondarParaCentavos(l.valor_repassado) !== arredondarParaCentavos(l.parte_medico);
  const taxa = recebidoDireto
    ? subtrair(l.base_bruta, l.imposto, l.parte_medico, l.parte_clinica)
    : subtrair(l.base_bruta, l.imposto, l.parte_medico);
  const mesDoAtendimento = l.data?.slice(0, 7) ?? null;
  return { ...l, recebidoDireto, taxa, atendimentoDe: mesDoAtendimento !== null && mesDoAtendimento < mes ? mesDoAtendimento : null };
}

const temGlosa = (l: LinhaDoDemonstrativo) => arredondarParaCentavos(l.glosa) !== 0n;

/**
 * Os procedimentos de um profissional no mês, agrupados por convênio, com o resumo de cada um. O total é a soma dos
 * lotes, cada um arredondado uma vez como o título: o líquido do mês dele na tabela. A soma dos convênios pode diferir em
 * centavos, porque cada convênio também é arredondado uma vez. Tela, página do médico e CSV saem daqui.
 */
export function montarExtrato(linhas: readonly LinhaDoDemonstrativo[], mes: string): Extrato {
  const explicadas = linhas.map((l) => explicarLinha(l, mes));

  const porConvenio = new Map<string, LinhaDoExtrato[]>();
  for (const l of explicadas) porConvenio.set(l.convenio, [...(porConvenio.get(l.convenio) ?? []), l]);
  const convenios = [...porConvenio]
    .map(([convenio, doConvenio]) => ({
      convenio,
      linhas: doConvenio,
      valor: centavos(doConvenio.map((l) => l.base_bruta)),
      imposto: centavos(doConvenio.map((l) => l.imposto)),
      taxa: centavos(doConvenio.map((l) => l.taxa)),
      parteMedico: centavos(doConvenio.map((l) => l.parte_medico)),
      parteClinica: centavos(doConvenio.map((l) => l.parte_clinica)),
      devolvido: centavos(doConvenio.filter((l) => l.recebidoDireto).map((l) => l.parte_clinica)),
      noAcerto: centavos(doConvenio.map((l) => l.valor_repassado)),
    }))
    .sort((a, b) => (a.noAcerto === b.noAcerto ? a.convenio.localeCompare(b.convenio, "pt-BR") : a.noAcerto > b.noAcerto ? -1 : 1));

  const porLote = new Map<string, LinhaDoExtrato[]>();
  for (const l of explicadas) porLote.set(l.numero_repasse, [...(porLote.get(l.numero_repasse) ?? []), l]);
  const lotes = [...porLote].map(([lote, doLote]) => ({
    lote,
    dataRepasse: doLote[0].data_repasse,
    total: centavos(doLote.map((l) => l.valor_repassado)),
  }));

  return {
    convenios,
    lotes,
    total: lotes.reduce((soma, l) => soma + l.total, 0n),
    antigos: explicadas.filter((l) => l.atendimentoDe !== null).length,
    glosados: explicadas.filter(temGlosa).length,
  };
}

/** A observação de uma linha, em português para o médico. */
export function observacaoDaLinha(l: LinhaDoExtrato): string {
  const partes: string[] = [];
  if (l.recebidoDireto) partes.push("Recebido direto do convênio; devolve a parte da clínica");
  if (l.atendimentoDe) partes.push(`Atendimento de ${rotuloDoMes(l.atendimentoDe)}`);
  if (temGlosa(l)) {
    const recuperado = arredondarParaCentavos(l.recuperado);
    partes.push(`Glosado ${centavosParaPlanilha(arredondarParaCentavos(l.glosa))}${recuperado !== 0n ? `, recuperado ${centavosParaPlanilha(recuperado)}` : ""}`);
  }
  return partes.join(" · ");
}

/**
 * O extrato em planilha, sem paciente, por convênio e com o lote em coluna. Vai também para o médico: a parte da clínica
 * só aparece onde ele a devolve (decisão de 16/12/2026, issue 49).
 */
export function planilhaDoDemonstrativo(linhas: readonly LinhaDoDemonstrativo[], mes: string): Planilha {
  const colunas = [
    "Convênio", "Data do atendimento", "Procedimento", "Lote", "Data do repasse", "Valor", "Imposto", "Taxa administrativa",
    "Parte do médico", "Devolve à clínica", "No acerto", "Observação",
  ];
  const extrato = montarExtrato(linhas, mes);
  const saida: string[][] = [];
  for (const g of extrato.convenios) {
    for (const l of g.linhas) {
      saida.push([
        l.convenio, formatarData(l.data), l.procedimento, l.numero_repasse, formatarData(l.data_repasse),
        valorParaPlanilha(l.base_bruta), valorParaPlanilha(l.imposto), valorParaPlanilha(l.taxa),
        valorParaPlanilha(l.parte_medico), l.recebidoDireto ? valorParaPlanilha(l.parte_clinica) : "", valorParaPlanilha(l.valor_repassado),
        observacaoDaLinha(l),
      ]);
    }
    saida.push([
      `Total ${g.convenio}`, "", "", "", "",
      centavosParaPlanilha(g.valor), centavosParaPlanilha(g.imposto), centavosParaPlanilha(g.taxa),
      centavosParaPlanilha(g.parteMedico), g.devolvido !== 0n ? centavosParaPlanilha(g.devolvido) : "", centavosParaPlanilha(g.noAcerto), "",
    ]);
  }
  saida.push(["Líquido do mês (soma dos lotes)", "", "", "", "", "", "", "", "", "", centavosParaPlanilha(extrato.total), ""]);
  return { colunas, linhas: saida };
}
