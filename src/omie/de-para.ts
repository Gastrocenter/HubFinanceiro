/**
 * O de-para com o Omie na tela (issue 25): as categorias que se pode escolher para um item e o estado da ligação.
 * As checagens de verdade estão no banco (`definir_categoria_omie_do_item`, `categorias_omie_lancaveis`).
 */

/** Uma linha de `categorias_omie_lancaveis` de uma natureza. */
export type CategoriaOmieDoBanco = { app: string; codigo: string; descricao: string | null };

/** Uma opção da lista: o mesmo código nos dois apps é uma opção só (a ligação vale nos dois). */
export type OpcaoDeCategoriaOmie = { codigo: string; descricao: string; apps: string[] };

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

export function opcoesDeCategoriaOmie(linhas: readonly CategoriaOmieDoBanco[]): OpcaoDeCategoriaOmie[] {
  const porCodigo = new Map<string, OpcaoDeCategoriaOmie>();
  for (const l of linhas) {
    const atual = porCodigo.get(l.codigo) ?? { codigo: l.codigo, descricao: l.descricao?.trim() || l.codigo, apps: [] };
    if (!atual.apps.includes(l.app)) atual.apps.push(l.app);
    porCodigo.set(l.codigo, atual);
  }
  return [...porCodigo.values()].map((o) => ({ ...o, apps: o.apps.sort() })).sort((a, b) => compararCodigos(a.codigo, b.codigo));
}

export type EstadoDaCategoriaOmie =
  | { estado: "sem" }
  | { estado: "ligada"; opcao: OpcaoDeCategoriaOmie; faltaEm: string[] }
  /** Ligada a um código que deixou de ser lançável (excluído, inativo ou virou totalizadora no Omie). */
  | { estado: "invalida"; codigo: string };

/** `apps`: os apps do Omie configurados; a ligação que falta num deles vira falta nas contas daquele app. */
export function estadoDaCategoriaOmie(
  codigo: string | null,
  opcoes: readonly OpcaoDeCategoriaOmie[],
  apps: readonly string[],
): EstadoDaCategoriaOmie {
  if (codigo === null) return { estado: "sem" };
  const opcao = opcoes.find((o) => o.codigo === codigo);
  if (!opcao) return { estado: "invalida", codigo };
  return { estado: "ligada", opcao, faltaEm: apps.filter((a) => !opcao.apps.includes(a)) };
}
