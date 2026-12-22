import { somarValores, type ValorExato } from "@/dominio/valor";
import { FILTROS_DO_OMIE, type EstadoDaContaNoOmie, type FiltroDoOmie } from "@/omie/estado-da-conta";
import { consultaDaFila, type FiltrosDeContas } from "./filtros";
import { periodoDoMes } from "./periodo";
import type { Natureza } from "./consultar-contas";

/**
 * A fila de trabalho no topo das telas de contas (22/12/2026), no lugar das pílulas de situação, dos chips do Omie e da
 * frase de totais. Dois grupos, cada um com uma escolha, que se combinam:
 * - Prazo: o mês inteiro, as vencidas de todos os meses, as que vencem em 7 dias e as pagas no mês. Cada uma é um filtro do
 *   banco, e o número vem do banco (`totais_contas_filtradas`).
 * - Etapa: o estado no Omie (esperando aprovação, prontas, com erro…), contado sobre as contas do prazo escolhido. O estado
 *   só existe aqui (`estadoDaContaNoOmie`), então a soma de cada etapa é feita por `somarValores` (CODING_STANDARDS.md).
 */

export const PRAZOS = ["mes", "vencidas", "vencem", "pagas"] as const;
export type Prazo = (typeof PRAZOS)[number];

export function rotuloDoPrazo(p: Prazo, natureza: Natureza): string {
  switch (p) {
    case "mes":
      return "Mês inteiro";
    case "vencidas":
      return "Vencidas (todos os meses)";
    case "vencem":
      return "Vencem em 7 dias";
    case "pagas":
      return natureza === "pagar" ? "Pagas no mês" : "Recebidas no mês";
  }
}

/** A mudança no endereço que escolhe o prazo. O estado no Omie, a categoria e o fornecedor ficam. */
export function mudancaDoPrazo(p: Prazo, f: FiltrosDeContas): Partial<FiltrosDeContas> {
  const mes = periodoDoMes(f.mes);
  switch (p) {
    case "vencidas":
    case "vencem":
      return { fila: p };
    case "mes":
      return { fila: null, ...mes, tipoDeData: "vencimento", situacoes: [] };
    case "pagas":
      return { fila: null, ...mes, tipoDeData: "efetivacao", situacoes: ["efetivada"] };
  }
}

/** Os filtros que o banco recebe para o número de um prazo: os de agora com a mudança do prazo. */
export function filtrosDoPrazo(p: Prazo, f: FiltrosDeContas, hoje: string): FiltrosDeContas {
  const g: FiltrosDeContas = { ...f, ...mudancaDoPrazo(p, f) };
  return g.fila ? { ...g, ...consultaDaFila(g.fila, hoje) } : g;
}

/** O prazo que corresponde aos filtros, ou nenhum (um período ou situação escolhidos no painel). */
export function prazoAtivo(f: FiltrosDeContas): Prazo | null {
  if (f.fila) return f.fila;
  const mes = periodoDoMes(f.mes);
  if (f.de !== mes.de || f.ate !== mes.ate) return null;
  if (f.tipoDeData === "vencimento" && f.situacoes.length === 0) return "mes";
  if (f.tipoDeData === "efetivacao" && f.situacoes.length === 1 && f.situacoes[0] === "efetivada") return "pagas";
  return null;
}

/** Só a conta a pagar passa por aprovação. As etapas raras aparecem quando têm conta ou estão escolhidas. */
const RARAS: readonly FiltroDoOmie[] = ["devolvida", "bloqueada", "mudou"];

export function etapasDaFila(natureza: Natureza, contagem: Record<FiltroDoOmie, number>, escolhida: FiltroDoOmie | null): FiltroDoOmie[] {
  return FILTROS_DO_OMIE.filter(
    (e) =>
      (natureza === "pagar" || (e !== "esperando" && e !== "devolvida")) &&
      (!RARAS.includes(e) || contagem[e] > 0 || escolhida === e),
  );
}

export type SomaDaEtapa = { contas: number; total: ValorExato };

/** Quantas contas e quanto em cada estado no Omie, sobre as contas que o banco devolveu para o prazo. */
export function somarPorEtapa(contas: readonly { omie: EstadoDaContaNoOmie; valor: ValorExato }[]): Record<FiltroDoOmie, SomaDaEtapa> {
  const valores = Object.fromEntries(FILTROS_DO_OMIE.map((e) => [e, [] as ValorExato[]])) as Record<FiltroDoOmie, ValorExato[]>;
  for (const c of contas) {
    if ((FILTROS_DO_OMIE as readonly string[]).includes(c.omie.estado)) valores[c.omie.estado as FiltroDoOmie].push(c.valor);
  }
  return Object.fromEntries(
    FILTROS_DO_OMIE.map((e) => [e, { contas: valores[e].length, total: somarValores(valores[e]) }]),
  ) as Record<FiltroDoOmie, SomaDaEtapa>;
}
