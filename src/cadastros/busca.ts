import { primeiro, type Busca } from "@/dominio/selecao";

/**
 * A busca das abas de Cadastros (issue 39), no endereço (`?q=`). Compara sem acento e sem diferença de maiúsculas:
 * "sao jose" acha "São José".
 */
export const lerBusca = (busca: Busca): string => (primeiro(busca, "q") ?? "").trim().slice(0, 100);

export const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function contemBusca(texto: string, q: string): boolean {
  if (!q) return true;
  return normalizar(texto).includes(normalizar(q));
}

/** O trecho para `ilike` no banco, com `%`, `_` e `\` escapados (o banco não tira o acento). */
export const trechoParaIlike = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
