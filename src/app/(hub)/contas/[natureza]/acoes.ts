"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/**
 * Aprovar e devolver contas a pagar no Hub (decidido com o usuário em 21/12/2026): a conta a pagar em aberto só vai ao
 * Omie depois de aprovada por quem tem `aprovar_despesa`. Enviar continua sendo outro passo, de quem tem `enviar_omie`.
 * O banco relê cada título, recusa se o valor não é o que a pessoa viu, guarda a origem aprovada e grava a auditoria.
 */

/** A chave do título de uma conta do ProDoctor (`titulos_do_omie`). */
const CHAVE_DE_CONTA = /^PD-[A-Z0-9_]+-\d+-\d+$/;
const VALOR = /^-?\d+(\.\d{1,2})?$/;
/** O mesmo limite do banco (`registrar_aprovacoes_omie`). */
const MAXIMO_POR_VEZ = 200;

function lerPedido(formulario: FormData): { chaves: string[]; valores: string[] } | null {
  const chaves = formulario.getAll("chave").map(String);
  const valores = formulario.getAll("valor").map(String);
  if (chaves.length === 0 || chaves.length !== valores.length || chaves.length > MAXIMO_POR_VEZ) return null;
  if (new Set(chaves).size !== chaves.length) return null;
  if (!chaves.every((c) => CHAVE_DE_CONTA.test(c)) || !valores.every((v) => VALOR.test(v))) return null;
  return { chaves, valores };
}

/** Aprova uma conta (botão da linha) ou várias (as marcadas na tabela). */
export async function aprovarContas(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("aprovar_despesa");
  const pedido = lerPedido(formulario);
  if (!pedido) return falha("Pedido inválido.");

  const { data: gravadas, error } = await criarClienteAdmin().rpc("registrar_aprovacoes_omie", {
    p_chaves: pedido.chaves,
    p_valores: pedido.valores,
    p_decisao: "aprovado",
    p_motivo: null,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(error.message);
  refresh();
  const n = pedido.chaves.length;
  if (gravadas === 0) return sucesso(n === 1 ? "Já estava aprovada." : "Já estavam aprovadas.");
  return sucesso(n === 1 ? "Conta aprovada: já pode ir ao Omie." : `${gravadas} contas aprovadas: já podem ir ao Omie.`);
}

/** Devolve uma conta com o motivo: ela não vai ao Omie até ser aprovada. */
export async function devolverConta(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("aprovar_despesa");
  const pedido = lerPedido(formulario);
  if (!pedido || pedido.chaves.length !== 1) return falha("Pedido inválido.");
  const motivo = String(formulario.get("motivo") ?? "").trim();
  if (!motivo) return falha("Escreva o motivo da devolução.");
  if (motivo.length > 500) return falha("O motivo passa de 500 caracteres.");

  const { data: gravadas, error } = await criarClienteAdmin().rpc("registrar_aprovacoes_omie", {
    p_chaves: pedido.chaves,
    p_valores: pedido.valores,
    p_decisao: "devolvido",
    p_motivo: motivo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(error.message);
  refresh();
  if (gravadas === 0) return sucesso("Já estava devolvida com esse motivo.");
  return sucesso("Conta devolvida, com o motivo na auditoria.");
}
