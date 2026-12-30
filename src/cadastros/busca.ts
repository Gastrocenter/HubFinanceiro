/** A busca das listas (issue 39): compara sem acento e sem diferença de maiúsculas, "sao jose" acha "São José". */
export const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function contemBusca(texto: string, q: string): boolean {
  if (!q) return true;
  return normalizar(texto).includes(normalizar(q));
}
