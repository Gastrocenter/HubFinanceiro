import { SENHA_MINIMA } from "./usuarios";

/**
 * Tela "Minha conta": a própria pessoa troca a senha. A senha atual é conferida no servidor antes da troca, para quem
 * achar o Hub aberto num computador não conseguir trocar a senha de outra pessoa.
 */
export type TrocaDeSenhaValida = { ok: true; atual: string; nova: string };
export type TrocaDeSenhaInvalida = { ok: false; erro: string };

export function validarTrocaDeSenha(entrada: {
  atual: unknown;
  nova: unknown;
  confirmacao: unknown;
}): TrocaDeSenhaValida | TrocaDeSenhaInvalida {
  const atual = String(entrada.atual ?? "");
  const nova = String(entrada.nova ?? "");
  const confirmacao = String(entrada.confirmacao ?? "");
  if (atual === "") return { ok: false, erro: "Escreva a sua senha atual." };
  if (nova.length < SENHA_MINIMA) return { ok: false, erro: `A nova senha precisa de pelo menos ${SENHA_MINIMA} caracteres.` };
  if (nova !== confirmacao) return { ok: false, erro: "As duas senhas novas não são iguais." };
  if (nova === atual) return { ok: false, erro: "A nova senha é igual à atual." };
  return { ok: true, atual, nova };
}
