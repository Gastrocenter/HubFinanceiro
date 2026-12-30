/**
 * A forma de pagamento ou recebimento que o ProDoctor manda (`formaEfetivacao`): "Boleto Bancário", "PIX", "DOC/TED",
 * "Débito Automático", "Cartão de Crédito"… Em conta aberta é a prevista; em conta paga, a usada. Pode vir vazia.
 */
export const SEM_FORMA = "nao-informada";

/** O valor do filtro no endereço: o texto do ProDoctor, ou `SEM_FORMA`. */
export const chaveDaForma = (forma: string | null | undefined): string => forma?.trim() || SEM_FORMA;

export const rotuloDaForma = (chave: string): string => (chave === SEM_FORMA ? "Não informada" : chave === "PIX" ? "Pix" : chave);

/**
 * Se a conta se paga com o Pix ou a conta do fornecedor: Pix, DOC/TED e a forma não informada, que pode ser uma delas. Boleto,
 * débito automático, cartão e dinheiro não usam esses dados, e avisar que faltam só atrapalharia (issue 57).
 */
export const pedePixOuConta = (chave: string): boolean => chave === SEM_FORMA || /pix|doc|ted/i.test(chave);

/** As formas das contas da lista, com quantas cada uma tem, da mais usada para a menos; as marcadas nunca somem. */
export function opcoesDeForma(chaves: readonly string[], marcadas: readonly string[]): { valor: string; rotulo: string }[] {
  const contas = new Map<string, number>(marcadas.map((m) => [m, 0]));
  for (const c of chaves) contas.set(c, (contas.get(c) ?? 0) + 1);
  return [...contas]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([valor, n]) => ({ valor, rotulo: `${rotuloDaForma(valor)} · ${n}` }));
}
