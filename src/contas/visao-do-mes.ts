import { mesDe, somarMeses, type Aba, type Mes } from "@/dominio/selecao";
import { somarValores, type ValorExato } from "@/dominio/valor";
import { comFiltros, lerFiltros, type FiltrosDeContas, type SituacaoDoFiltro } from "./filtros";
import { periodoDoMes } from "./periodo";
import type { Natureza } from "./consultar-contas";

/**
 * As peças do topo das telas de contas no layout do finora (issue 30): blocos e rosca do mês, pílulas de situação,
 * vencidos por mês e o link de uma conta. Cada número sai de um filtro da tela de contas e o link abre esse mesmo
 * filtro, então o bloco e a tabela somam igual.
 */

/** O filtro de um bloco: o mês inteiro pelo vencimento, numa situação, sem categoria nem fornecedor. */
export function filtroDoBloco(f: FiltrosDeContas, situacoes: SituacaoDoFiltro[], mes: Mes = f.mes): FiltrosDeContas {
  return {
    ...f,
    mes,
    comparar: mes === f.mes ? f.comparar : somarMeses(mes, -1),
    ...periodoDoMes(mes),
    tipoDeData: "vencimento",
    situacoes,
    categorias: [],
    fornecedor: null,
  };
}

/** O link da tabela com exatamente o filtro do bloco. */
export const linkDoBloco = (caminho: string, filtro: FiltrosDeContas, hoje: string) => comFiltros(caminho, filtro, {}, hoje);

/** As pílulas de situação, como no finora. Só trocam a situação: o resto dos filtros fica. */
export const PILULAS = [
  { chave: "todos", situacoes: [] },
  { chave: "a-vencer", situacoes: ["aberta"] },
  { chave: "vencidos", situacoes: ["vencida"] },
  { chave: "efetivados", situacoes: ["efetivada"] },
] as const satisfies readonly { chave: string; situacoes: readonly SituacaoDoFiltro[] }[];

export type ChaveDaPilula = (typeof PILULAS)[number]["chave"];

/** A pílula que corresponde às situações marcadas, ou nenhuma (ex.: "aberta" e "vencida" juntas, pelo painel). */
export function pilulaAtiva(situacoes: readonly SituacaoDoFiltro[]): ChaveDaPilula | null {
  const igual = (a: readonly string[]) => a.length === situacoes.length && a.every((s) => situacoes.includes(s as SituacaoDoFiltro));
  return PILULAS.find((p) => igual(p.situacoes))?.chave ?? null;
}

export const linkDaPilula = (caminho: string, f: FiltrosDeContas, chave: ChaveDaPilula, hoje: string) =>
  comFiltros(caminho, f, { situacoes: [...PILULAS.find((p) => p.chave === chave)!.situacoes] }, hoje);

export type ContaComVencimento = { natureza: Natureza; vencimento: string; valor: ValorExato };
export type VencidosDoMes = { mes: Mes; contas: number; total: ValorExato };

/**
 * As contas em aberto que venceram antes de hoje, somadas por mês de vencimento (o mais recente primeiro). A tela de
 * contas filtra um mês por vez: cada mês vira um link, e os meses juntos somam o vencido de todos os meses.
 */
export function vencidosPorMes(contas: readonly ContaComVencimento[], natureza: Natureza, hoje: string): VencidosDoMes[] {
  const porMes = new Map<Mes, ValorExato[]>();
  for (const c of contas) {
    if (c.natureza !== natureza || c.vencimento >= hoje) continue;
    const mes = mesDe(c.vencimento);
    porMes.set(mes, [...(porMes.get(mes) ?? []), c.valor]);
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mes, valores]) => ({ mes, contas: valores.length, total: somarValores(valores) }));
}

/**
 * O link de uma conta: a tela de contas no mês do vencimento, naquele dia, na situação dela e do mesmo fornecedor. É o
 * link dos próximos vencimentos do painel, dos cartões "Aguardando" e da agenda.
 */
export function linkDaConta(
  c: { natureza: Natureza; vencimento: string; fornecedor: string | null },
  situacao: SituacaoDoFiltro,
  aba: Aba,
  hoje: string,
): string {
  const mes = mesDe(c.vencimento);
  return comFiltros(
    `/contas/${c.natureza}`,
    { ...lerFiltros({}, hoje), aba },
    { mes, comparar: somarMeses(mes, -1), de: c.vencimento, ate: c.vencimento, situacoes: [situacao], fornecedor: c.fornecedor },
    hoje,
  );
}

/** A situação de uma linha de `listar_contas` como no filtro: paga ou recebida, vencida ou em aberto. */
export const situacaoDaLinha = (l: { situacao: string; vencida: boolean }): SituacaoDoFiltro =>
  l.situacao === "PAGA" || l.situacao === "RECEBIDA" ? "efetivada" : l.vencida ? "vencida" : "aberta";
