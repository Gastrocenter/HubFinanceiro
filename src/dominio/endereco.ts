/**
 * Troca parâmetros de uma query (sem "?") e mantém o resto: a seleção comum e os outros filtros da tela. `null` tira o
 * parâmetro. Para os links de ordenação, período e página das telas.
 */
export function trocarParametros(query: string, mudanca: Record<string, string | null>): string {
  const busca = new URLSearchParams(query);
  for (const [chave, valor] of Object.entries(mudanca)) {
    if (valor === null) busca.delete(chave);
    else busca.set(chave, valor);
  }
  return busca.toString();
}

/** O caminho com a query, sem "?" pendurado quando ela é vazia. */
export const comQuery = (caminho: string, query: string) => (query ? `${caminho}?${query}` : caminho);
