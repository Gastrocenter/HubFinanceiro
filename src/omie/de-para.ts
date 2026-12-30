/**
 * O de-para com o Omie na tela (issues 25 e 58): as categorias que se pode escolher para um item, app por app, o estado
 * da ligação e a sugestão pelo nome. As checagens de verdade estão no banco (`definir_categoria_omie_do_item`).
 */

/** Uma linha de `categorias_omie_lancaveis` de uma natureza. */
export type CategoriaOmieDoBanco = { app: string; codigo: string; descricao: string | null };

export type OpcaoDeCategoriaOmie = { codigo: string; descricao: string };

/** As opções de cada app. O mesmo código pode ser outra categoria no outro app: nunca juntar as duas listas. */
export type OpcoesPorApp = Record<string, OpcaoDeCategoriaOmie[]>;

/** "2.10.3" antes de "2.9.1" seria errado: compara número a número. */
export function compararCodigos(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

export function opcoesDeCategoriaOmie(linhas: readonly CategoriaOmieDoBanco[]): OpcoesPorApp {
  const porApp: OpcoesPorApp = {};
  for (const l of linhas) (porApp[l.app] ??= []).push({ codigo: l.codigo, descricao: l.descricao?.trim() || l.codigo });
  for (const opcoes of Object.values(porApp)) opcoes.sort((a, b) => compararCodigos(a.codigo, b.codigo));
  return porApp;
}

export type EstadoDaCategoriaOmie =
  | { estado: "sem" }
  | { estado: "ligada"; opcao: OpcaoDeCategoriaOmie }
  /** Ligada a um código que deixou de ser lançável no app (excluído, inativo ou virou totalizadora). */
  | { estado: "invalida"; codigo: string };

/** O estado da ligação num app; `opcoes` são as daquele app. */
export function estadoDaCategoriaOmie(codigo: string | null, opcoes: readonly OpcaoDeCategoriaOmie[]): EstadoDaCategoriaOmie {
  if (codigo === null) return { estado: "sem" };
  const opcao = opcoes.find((o) => o.codigo === codigo);
  return opcao ? { estado: "ligada", opcao } : { estado: "invalida", codigo };
}

/**
 * Os grupos que já vêm em todo app do Omie (0, 1.01 a 1.04 e 2.01 a 2.09, lidos dos dois apps em 28/12/2026). O plano da
 * clínica entra depois deles.
 */
const GRUPO_PADRAO_DO_OMIE = /^(0|1\.0[1-4]|2\.0[1-9])(\.|$)/;

/** As categorias do plano da clínica no app, sem as que já vêm no Omie. Vazio: o plano não foi importado. */
export const doPlanoDaClinica = (opcoes: readonly OpcaoDeCategoriaOmie[]) => opcoes.filter((o) => !GRUPO_PADRAO_DO_OMIE.test(o.codigo));

/** "Frete de Compra (STELLA)" é "Frete de Compra": a contabilidade marca a unidade no fim do nome. */
export const semSufixoDaUnidade = (nome: string) => nome.replace(/(\s*\(\s*(stella|sabin|tni)\s*\))+\s*$/i, "").trim();

const nomeParaComparar = (nome: string) =>
  semSufixoDaUnidade(nome)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export type SugestaoDeCategoria = { item: string; codigo: string; descricao: string };

/**
 * Sugere a categoria de mesmo nome, sem acento, caixa e sufixo da unidade. Só quando há uma única no plano da clínica:
 * nome repetido ou abreviado fica para a pessoa escolher.
 */
export function sugerirCategoriasOmie(itensSemLigacao: readonly string[], opcoes: readonly OpcaoDeCategoriaOmie[]): SugestaoDeCategoria[] {
  const porNome = new Map<string, OpcaoDeCategoriaOmie[]>();
  for (const o of doPlanoDaClinica(opcoes)) {
    const nome = nomeParaComparar(o.descricao);
    porNome.set(nome, [...(porNome.get(nome) ?? []), o]);
  }
  return itensSemLigacao.flatMap((item) => {
    const achadas = porNome.get(nomeParaComparar(item)) ?? [];
    return achadas.length === 1 ? [{ item, ...achadas[0] }] : [];
  });
}
