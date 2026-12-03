import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { primeiro, somarMeses, type Busca, type Mes } from "@/dominio/selecao";
import { compararValores, somarValores, type ValorExato } from "@/dominio/valor";
import { centavosParaPlanilha, valorParaPlanilha, type Planilha } from "@/omie/planilhas";

/**
 * Médicos e produtividade (issue 35). A produção vem de `producao_por_profissional` (mesma base da tela de receita) e
 * o repasse de `resumo_repasses` mês a mês (o mesmo da tela de repasses). Aqui só se junta, divide e ordena.
 */

export const PERIODOS = ["mes", "3m", "12m"] as const;
export type Periodo = (typeof PERIODOS)[number];
export const ROTULO_DO_PERIODO: Record<Periodo, string> = { mes: "Mês", "3m": "3 meses", "12m": "12 meses" };
const MESES_DO_PERIODO: Record<Periodo, number> = { mes: 1, "3m": 3, "12m": 12 };

export const lerPeriodo = (busca: Busca): Periodo => {
  const p = primeiro(busca, "periodo");
  return PERIODOS.includes(p as Periodo) ? (p as Periodo) : "mes";
};

/** Os meses do período, terminando no mês escolhido: do mais antigo ao escolhido. */
export function mesesDoPeriodo(mes: Mes, periodo: Periodo): Mes[] {
  const n = MESES_DO_PERIODO[periodo];
  return Array.from({ length: n }, (_, i) => somarMeses(mes, i - n + 1));
}

/** Linha de `producao_por_profissional`. */
export type LinhaDeProducao = {
  agrupamento: "total" | "profissional";
  profissional_id: number | null;
  nome: string;
  eh_medico: boolean | null;
  especialidade: string | null;
  procedimentos: number;
  dias: number;
  bruto: ValorExato;
  glosa: ValorExato;
  recuperado: ValorExato;
  liquido: ValorExato;
};

/** Linha 'profissional' de `resumo_repasses` de um mês. */
export type RepasseDoProfissional = { profissional_id: number | null; nome: string; total_centavos: string };

/** O mesmo profissional nas duas fontes: pelo cadastro, ou pelo nome de origem quando não tem de-para. */
export const chaveDoProfissional = (id: number | null, nome: string) => (id !== null ? `id:${id}` : `nome:${nome}`);

export type LinhaDoRanking = {
  chave: string;
  profissionalId: number | null;
  nome: string;
  especialidade: string | null;
  procedimentos: number;
  bruto: ValorExato;
  glosa: ValorExato;
  /** Bruto por procedimento, em centavos, meio para cima. */
  ticketCentavos: bigint;
  /** `null` quando o perfil não vê repasse. */
  repasseCentavos: bigint | null;
};

export type Agregado = { profissionais: number; procedimentos: number; bruto: ValorExato; glosa: ValorExato; repasseCentavos: bigint | null };

export type Ranking = {
  medicos: LinhaDoRanking[];
  /** Marcados como não médico no cadastro. */
  outros: Agregado;
  /** Sem de-para ou ainda sem revisão (médico ou não): abrem Cadastros. */
  naoRevisados: Agregado;
  total: Agregado;
  /** Dias com atendimento no período (a base da média por dia). */
  dias: number;
};

/** Divisão inteira meio para cima, para positivos (centavos ÷ quantidade). */
export const dividirArredondando = (a: bigint, b: bigint) => (b === 0n ? 0n : (2n * a + b) / (2n * b));

export function ticketMedio(bruto: ValorExato, procedimentos: number): bigint {
  return dividirArredondando(arredondarParaCentavos(bruto), BigInt(procedimentos));
}

const somarCentavos = (v: (bigint | null)[]) => (v.some((x) => x === null) ? null : v.reduce<bigint>((s, x) => s + (x as bigint), 0n));

function agregar(linhas: LinhaDoRanking[]): Agregado {
  return {
    profissionais: linhas.length,
    procedimentos: linhas.reduce((s, l) => s + l.procedimentos, 0),
    bruto: somarValores(linhas.map((l) => l.bruto)),
    glosa: somarValores(linhas.map((l) => l.glosa)),
    repasseCentavos: somarCentavos(linhas.map((l) => l.repasseCentavos)),
  };
}

/**
 * Junta a produção e o repasse do período. Quem só tem repasse (sem produção no período) entra com produção zero, para
 * o repasse do ranking bater com a tela de repasses. `repasses` é `null` quando o perfil não vê repasse.
 */
export function montarRanking(
  producao: readonly LinhaDeProducao[],
  repasses: readonly RepasseDoProfissional[] | null,
  /** O cadastro (`profissionais.eh_medico`), para quem só tem repasse no período. */
  cadastro: ReadonlyMap<number, boolean | null> = new Map(),
): Ranking {
  const repassePorChave = new Map<string, bigint>();
  const nomes = new Map<string, string>();
  for (const r of repasses ?? []) {
    const chave = chaveDoProfissional(r.profissional_id, r.nome);
    repassePorChave.set(chave, (repassePorChave.get(chave) ?? 0n) + BigInt(r.total_centavos));
    nomes.set(chave, r.nome);
  }
  const profissionais = producao.filter((l) => l.agrupamento === "profissional");
  const ehMedico = new Map<string, boolean | null>();
  const linhas: LinhaDoRanking[] = profissionais.map((l) => {
    const chave = chaveDoProfissional(l.profissional_id, l.nome);
    ehMedico.set(chave, l.profissional_id === null ? null : l.eh_medico);
    return {
      chave,
      profissionalId: l.profissional_id,
      nome: l.nome,
      especialidade: l.especialidade,
      procedimentos: l.procedimentos,
      bruto: l.bruto,
      glosa: l.glosa,
      ticketCentavos: ticketMedio(l.bruto, l.procedimentos),
      repasseCentavos: repasses === null ? null : (repassePorChave.get(chave) ?? 0n),
    };
  });
  // Só repasse no período: o profissional entra com produção zero, e o cadastro diz se é médico.
  for (const [chave, centavos] of repassePorChave) {
    if (linhas.some((l) => l.chave === chave)) continue;
    const id = chave.startsWith("id:") ? Number(chave.slice(3)) : null;
    linhas.push({ chave, profissionalId: id, nome: nomes.get(chave) ?? chave, especialidade: null, procedimentos: 0, bruto: "0", glosa: "0", ticketCentavos: 0n, repasseCentavos: centavos });
    ehMedico.set(chave, id === null ? null : (cadastro.get(id) ?? null));
  }
  const medicos = linhas.filter((l) => ehMedico.get(l.chave) === true);
  const outros = linhas.filter((l) => ehMedico.get(l.chave) === false);
  const naoRevisados = linhas.filter((l) => ehMedico.get(l.chave) === null || ehMedico.get(l.chave) === undefined);
  const total = producao.find((l) => l.agrupamento === "total");
  return {
    medicos: ordenarRanking(medicos, "bruto", "desc"),
    outros: agregar(outros),
    naoRevisados: agregar(naoRevisados),
    total: agregar(linhas),
    dias: total?.dias ?? 0,
  };
}

export const COLUNAS_DO_RANKING = ["nome", "especialidade", "procedimentos", "bruto", "glosa", "ticket", "repasse"] as const;
export type ColunaDoRanking = (typeof COLUNAS_DO_RANKING)[number];
export type Direcao = "asc" | "desc";

export function lerOrdem(busca: Busca): { coluna: ColunaDoRanking; direcao: Direcao } {
  const coluna = primeiro(busca, "ordem");
  const direcao = primeiro(busca, "dir");
  return {
    coluna: COLUNAS_DO_RANKING.includes(coluna as ColunaDoRanking) ? (coluna as ColunaDoRanking) : "bruto",
    direcao: direcao === "asc" ? "asc" : "desc",
  };
}

const cmpBig = (a: bigint, b: bigint) => (a < b ? -1 : a > b ? 1 : 0);

/** Ordena por qualquer coluna, exato no dinheiro; empate pelo nome. */
export function ordenarRanking(linhas: readonly LinhaDoRanking[], coluna: ColunaDoRanking, direcao: Direcao): LinhaDoRanking[] {
  const cmp = (a: LinhaDoRanking, b: LinhaDoRanking): number => {
    switch (coluna) {
      case "nome":
        return a.nome.localeCompare(b.nome, "pt-BR");
      case "especialidade":
        return (a.especialidade ?? "").localeCompare(b.especialidade ?? "", "pt-BR");
      case "procedimentos":
        return a.procedimentos - b.procedimentos;
      case "bruto":
        return compararValores(a.bruto, b.bruto);
      case "glosa":
        return compararValores(a.glosa, b.glosa);
      case "ticket":
        return cmpBig(a.ticketCentavos, b.ticketCentavos);
      case "repasse":
        return cmpBig(a.repasseCentavos ?? 0n, b.repasseCentavos ?? 0n);
    }
  };
  const sinal = direcao === "asc" ? 1 : -1;
  return [...linhas].sort((a, b) => sinal * cmp(a, b) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** "12,5": quantidade por dia com uma casa, para contagem (não é dinheiro). Sem dia, "—". */
export function mediaPorDia(procedimentos: number, dias: number): string {
  if (dias === 0) return "—";
  const decimos = Math.round((procedimentos * 10) / dias);
  return `${Math.floor(decimos / 10)},${decimos % 10}`;
}

/** O ranking como planilha (`montarCsv`), com as linhas de fora (não médicos, não revisados) e o total. */
export function planilhaDoRanking(r: Ranking): Planilha {
  const repasse = (c: bigint | null) => (c === null ? "" : centavosParaPlanilha(c));
  const agregado = (nome: string, a: Agregado) => [nome, "", String(a.procedimentos), valorParaPlanilha(a.bruto), valorParaPlanilha(a.glosa), "", repasse(a.repasseCentavos)];
  return {
    colunas: ["Médico", "Especialidade", "Procedimentos", "Produzido", "Glosa", "Ticket médio", "Repasse"],
    linhas: [
      ...r.medicos.map((m) => [
        m.nome,
        m.especialidade ?? "",
        String(m.procedimentos),
        valorParaPlanilha(m.bruto),
        valorParaPlanilha(m.glosa),
        centavosParaPlanilha(m.ticketCentavos),
        repasse(m.repasseCentavos),
      ]),
      ...(r.outros.profissionais > 0 ? [agregado(`Outros profissionais (${r.outros.profissionais})`, r.outros)] : []),
      ...(r.naoRevisados.profissionais > 0 ? [agregado(`Não revisados (${r.naoRevisados.profissionais})`, r.naoRevisados)] : []),
      agregado("Total", r.total),
    ],
  };
}
