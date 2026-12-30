import { formatarData } from "@/dominio/formatar-data";
import { primeiro, type Busca } from "@/dominio/selecao";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";

/**
 * A lista de procedimentos da tela de receita (issue 38): as pílulas Todos, Com glosa e Recuperados, a página e a
 * planilha. Uma linha por procedimento de `listar_procedimentos`, sem paciente (ADR-0005).
 */

export const FILTROS_DE_GLOSA = ["todos", "glosa", "recuperado"] as const;
export type FiltroDeGlosa = (typeof FILTROS_DE_GLOSA)[number];

export const PROCEDIMENTOS_POR_PAGINA = 50;

export type LinhaDeProcedimento = {
  id: number;
  data: string | null;
  procedimento: string;
  profissional: string;
  convenio: string;
  quantidade: string | null;
  bruto: string;
  glosa: string;
  recuperado: string;
  total_linhas: number;
  total_bruto: string;
  total_glosa: string;
  total_recuperado: string;
};

/** O filtro (`?glosa=`) e a página (`?pagina=`, a partir de 1). Valor inválido cai no padrão. */
export function lerLista(busca: Busca): { filtro: FiltroDeGlosa; pagina: number } {
  const filtro = primeiro(busca, "glosa");
  const pagina = Number.parseInt(primeiro(busca, "pagina") ?? "", 10);
  return {
    filtro: FILTROS_DE_GLOSA.includes(filtro as FiltroDeGlosa) ? (filtro as FiltroDeGlosa) : "todos",
    pagina: Number.isSafeInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

export type VisaoDaReceita = "resumo" | "procedimentos";

/** A aba da tela (`?ver=`). Link antigo com filtro de glosa ou página já era da lista: abre nela. */
export function lerVisao(busca: Busca): VisaoDaReceita {
  const daLista = ["glosa", "pagina"].some((chave) => primeiro(busca, chave) !== undefined);
  return primeiro(busca, "ver") === "procedimentos" || daLista ? "procedimentos" : "resumo";
}

/** As linhas da página, para o `.range()` do PostgREST (os dois lados inclusivos). */
export const faixaDaPagina = (pagina: number) => ({
  de: (pagina - 1) * PROCEDIMENTOS_POR_PAGINA,
  ate: pagina * PROCEDIMENTOS_POR_PAGINA - 1,
});

export const totalDePaginas = (linhas: number) => Math.max(1, Math.ceil(linhas / PROCEDIMENTOS_POR_PAGINA));

/** A query da tela com o filtro e a página trocados: a seleção comum e o resto ficam; o padrão some do endereço. */
export function comLista(query: string, mudanca: { filtro?: FiltroDeGlosa; pagina?: number }): string {
  const busca = new URLSearchParams(query);
  if (mudanca.filtro !== undefined) {
    busca.delete("pagina");
    if (mudanca.filtro === "todos") busca.delete("glosa");
    else busca.set("glosa", mudanca.filtro);
  }
  if (mudanca.pagina !== undefined) {
    if (mudanca.pagina <= 1) busca.delete("pagina");
    else busca.set("pagina", String(mudanca.pagina));
  }
  return busca.toString();
}

/** A lista como planilha (`montarCsv`: BOM, `;`, valor "1234,56"), com as mesmas linhas e na mesma ordem da tela. */
export function planilhaDeProcedimentos(linhas: readonly LinhaDeProcedimento[]): Planilha {
  return {
    colunas: ["Data", "Procedimento", "Profissional", "Convênio", "Quantidade", "Valor", "Glosa", "Recuperado"],
    linhas: linhas.map((l) => [
      formatarData(l.data),
      l.procedimento,
      l.profissional,
      l.convenio,
      (l.quantidade ?? "").replace(".", ","),
      valorParaPlanilha(l.bruto),
      valorParaPlanilha(l.glosa),
      valorParaPlanilha(l.recuperado),
    ]),
  };
}
