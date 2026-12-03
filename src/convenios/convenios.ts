import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { percentual, type Percentual } from "@/dominio/indicadores-financeiros";
import { primeiro, type Busca } from "@/dominio/selecao";
import { compararValores, negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";

/**
 * Convênios (issue 36): produção, glosa e a receber de cada convênio. Os números vêm somados do banco
 * (`producao_por_convenio`, `resumo_do_convenio`); aqui só se calcula taxa e margem, ordena e monta a planilha.
 */

/** Linha de `producao_por_convenio`. */
export type LinhaDoConvenio = {
  convenio_id: number | null;
  nome: string;
  unidade: string | null;
  procedimentos: number;
  bruto: ValorExato;
  glosa: ValorExato;
  recuperado: ValorExato;
  liquido: ValorExato;
  a_receber: ValorExato;
  contas_a_receber: number;
};

export const ROTULO_DA_UNIDADE: Record<string, string> = { stella: "Stella Central", sabin: "Albert Sabin" };
export const rotuloDaUnidade = (u: string | null) => (u ? (ROTULO_DA_UNIDADE[u] ?? u) : "Sem unidade");

/** Glosa sobre o produzido; sem produção, `null`. */
export const taxaDeGlosa = (glosa: ValorExato, bruto: ValorExato): Percentual | null =>
  percentual(arredondarParaCentavos(glosa), arredondarParaCentavos(bruto));

/** Produzido menos glosa menos repasse, em centavos: o bruto menos a glosa arredondado uma vez, menos o repasse. */
export const margemCentavos = (bruto: ValorExato, glosa: ValorExato, repasseCentavos: bigint) =>
  arredondarParaCentavos(somarValores([bruto, negarValor(glosa)])) - repasseCentavos;

export const COLUNAS_DOS_CONVENIOS = ["nome", "unidade", "bruto", "glosa", "taxa", "recuperado", "a_receber"] as const;
export type ColunaDosConvenios = (typeof COLUNAS_DOS_CONVENIOS)[number];

export function lerOrdemDosConvenios(busca: Busca): { coluna: ColunaDosConvenios; direcao: "asc" | "desc" } {
  const coluna = primeiro(busca, "ordem");
  return {
    coluna: COLUNAS_DOS_CONVENIOS.includes(coluna as ColunaDosConvenios) ? (coluna as ColunaDosConvenios) : "bruto",
    direcao: primeiro(busca, "dir") === "asc" ? "asc" : "desc",
  };
}

/** A taxa comparada sem ponto flutuante: glosa₁ × bruto₂ contra glosa₂ × bruto₁. Sem produção fica por último. */
function compararTaxa(a: LinhaDoConvenio, b: LinhaDoConvenio): number {
  const ba = arredondarParaCentavos(a.bruto);
  const bb = arredondarParaCentavos(b.bruto);
  if (ba === 0n || bb === 0n) return ba === bb ? 0 : ba === 0n ? -1 : 1;
  const x = arredondarParaCentavos(a.glosa) * bb;
  const y = arredondarParaCentavos(b.glosa) * ba;
  return x < y ? -1 : x > y ? 1 : 0;
}

export function ordenarConvenios(linhas: readonly LinhaDoConvenio[], coluna: ColunaDosConvenios, direcao: "asc" | "desc") {
  const cmp = (a: LinhaDoConvenio, b: LinhaDoConvenio): number => {
    switch (coluna) {
      case "nome":
        return a.nome.localeCompare(b.nome, "pt-BR");
      case "unidade":
        return rotuloDaUnidade(a.unidade).localeCompare(rotuloDaUnidade(b.unidade), "pt-BR");
      case "taxa":
        return compararTaxa(a, b);
      default:
        return compararValores(a[coluna], b[coluna]);
    }
  };
  const sinal = direcao === "asc" ? 1 : -1;
  return [...linhas].sort((a, b) => sinal * cmp(a, b) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export function planilhaDeConvenios(linhas: readonly LinhaDoConvenio[]): Planilha {
  return {
    colunas: ["Convênio", "Unidade", "Procedimentos", "Produzido", "Glosa", "Taxa de glosa", "Recuperado", "Líquido", "A receber", "Contas a receber"],
    linhas: linhas.map((l) => [
      l.nome,
      rotuloDaUnidade(l.unidade),
      String(l.procedimentos),
      valorParaPlanilha(l.bruto),
      valorParaPlanilha(l.glosa),
      taxaDeGlosa(l.glosa, l.bruto)?.texto ?? "",
      valorParaPlanilha(l.recuperado),
      valorParaPlanilha(l.liquido),
      valorParaPlanilha(l.a_receber),
      String(l.contas_a_receber),
    ]),
  };
}
