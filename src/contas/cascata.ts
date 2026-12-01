import { compararValores, negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import type { Natureza } from "./consultar-contas";
import { SLUG_SEM_CATEGORIA } from "./categorias";

/** Uma linha de `realizado_por_categoria` (issues 17 e 18): o realizado do mês numa categoria, já somado exato no banco. */
export type CategoriaRealizada = {
  natureza: Natureza;
  categoria: string;
  categoriaSlug: string;
  /** Investimento e Retirada: abaixo do resultado operacional, dentro da sobra de caixa. Decidido no banco. */
  abaixoDaLinha: boolean;
  contas: number;
  total: ValorExato;
};

export type Degrau = {
  tipo: "entrada" | "saida" | "subtotal";
  rotulo: string;
  /** O tamanho do degrau (positivo numa saída que tira dinheiro). */
  valor: ValorExato;
  /** Onde a barra começa e termina, no acumulado. */
  de: ValorExato;
  ate: ValorExato;
  /** Os slugs de categoria que o degrau junta (para abrir Contas a pagar filtrada); vazio em entrada e subtotal. */
  categorias: string[];
  abaixoDaLinha: boolean;
};

export type Cascata = { degraus: Degrau[]; operacional: ValorExato; sobra: ValorExato };


/** Despesa do mês abaixo deste valor vai para o degrau "Outras" da cascata (corte fixo, issue 18). */
export const CORTE_DE_OUTRAS: ValorExato = "5000";

/** O que sai numa categoria: pago − recebido nela (conta a receber num item de despesa devolve dinheiro, D-3). */
function liquidoPorCategoria(linhas: readonly CategoriaRealizada[]) {
  const porSlug = new Map<string, { rotulo: string; valores: ValorExato[] }>();
  for (const l of linhas) {
    const atual = porSlug.get(l.categoriaSlug) ?? { rotulo: l.categoria, valores: [] };
    atual.valores.push(l.natureza === "pagar" ? l.total : negarValor(l.total));
    porSlug.set(l.categoriaSlug, atual);
  }
  return [...porSlug].map(([slug, { rotulo, valores }]) => ({ slug, rotulo, valor: somarValores(valores) }));
}

const maiorPrimeiro = <T extends { valor: ValorExato; rotulo: string }>(a: T, b: T) =>
  compararValores(b.valor, a.valor) || a.rotulo.localeCompare(b.rotulo, "pt-BR");

/**
 * As barras de "Para onde vai o dinheiro" (issue 17): a despesa paga operacional do mês por categoria (sem Investimento
 * e Retirada, que ficam abaixo da linha), da maior para a menor. "Sem categoria" é uma barra como as outras. A soma é o
 * pago do resultado realizado; o painel mostra esse total do banco, não uma soma daqui.
 */
export function despesasDoMes(linhas: readonly CategoriaRealizada[]): CategoriaRealizada[] {
  return linhas
    .filter((l) => l.natureza === "pagar" && !l.abaixoDaLinha)
    .sort((a, b) => compararValores(b.total, a.total) || a.categoria.localeCompare(b.categoria, "pt-BR"));
}

/**
 * A cascata do mês (issue 18): entradas → − cada categoria de despesa → = resultado operacional → − Investimento →
 * − Retirada → = sobra de caixa. As entradas são o recebido operacional; cada degrau de despesa é o pago na categoria.
 * Categorias abaixo de `corte` viram um degrau "Outras", menos "Sem categoria", que tem sempre o seu. Tudo exato
 * (somarValores, exceção em CODING_STANDARDS); o operacional é o realizado da issue 16 pela mesma base.
 */
export function montarCascata(linhas: readonly CategoriaRealizada[], { corte }: { corte: ValorExato }): Cascata {
  const operacionais = linhas.filter((l) => !l.abaixoDaLinha);
  const entradas = somarValores(operacionais.filter((l) => l.natureza === "receber").map((l) => l.total));
  const despesas = liquidoPorCategoria(operacionais.filter((l) => l.natureza === "pagar"));
  const abaixo = liquidoPorCategoria(linhas.filter((l) => l.abaixoDaLinha)).sort(maiorPrimeiro);

  const pequenas = despesas.filter((d) => d.slug !== SLUG_SEM_CATEGORIA && compararValores(d.valor, corte) < 0);
  const visiveis = despesas.filter((d) => !pequenas.includes(d)).sort(maiorPrimeiro);
  const outras = pequenas.length > 0
    ? [{ slug: "", rotulo: "Outras", valor: somarValores(pequenas.map((d) => d.valor)), slugs: pequenas.sort(maiorPrimeiro).map((d) => d.slug) }]
    : [];

  const degraus: Degrau[] = [
    { tipo: "entrada", rotulo: "Entradas", valor: entradas, de: "0", ate: entradas, categorias: [], abaixoDaLinha: false },
  ];
  let acumulado = entradas;
  const descer = (rotulo: string, valor: ValorExato, categorias: string[], abaixoDaLinha: boolean) => {
    const ate = somarValores([acumulado, negarValor(valor)]);
    degraus.push({ tipo: "saida", rotulo, valor, de: acumulado, ate, categorias, abaixoDaLinha });
    acumulado = ate;
  };
  const subtotal = (rotulo: string) =>
    degraus.push({ tipo: "subtotal", rotulo, valor: acumulado, de: "0", ate: acumulado, categorias: [], abaixoDaLinha: false });

  for (const d of visiveis) descer(d.rotulo, d.valor, [d.slug], false);
  for (const o of outras) descer(o.rotulo, o.valor, o.slugs, false);
  subtotal("Resultado operacional");
  const operacional = acumulado;
  for (const a of abaixo) descer(a.rotulo, a.valor, [a.slug], true);
  subtotal("Sobra de caixa");

  return { degraus, operacional, sobra: acumulado };
}
