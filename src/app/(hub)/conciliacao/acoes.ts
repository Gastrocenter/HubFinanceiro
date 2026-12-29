"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/**
 * As ações da conciliação (issue 56). O banco confere tudo de novo e audita na mesma transação: mesmo valor e sentido,
 * linha pendente, conta sem outra linha. Por enquanto só no Hub: marcar no Omie entra depois de testar com um caso real.
 */

const id = (f: FormData, campo: string) => {
  const n = Number(f.get(campo));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export async function conciliarLinha(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  const conta = id(formulario, "conta");
  if (!linha || !conta) return falha("Linha ou conta inválida.");
  const { error } = await criarClienteAdmin().rpc("conciliar_linha", { p_linha_id: linha, p_conta_id: conta, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Linha conciliada.");
}

export async function aceitarSugestoes(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  let pares: { linha: number; conta: number }[];
  try {
    const lidos = JSON.parse(String(formulario.get("pares") ?? "[]")) as unknown;
    if (!Array.isArray(lidos)) throw new Error();
    pares = lidos.map((p) => ({ linha: Number((p as { linha: unknown }).linha), conta: Number((p as { conta: unknown }).conta) }));
    if (pares.some((p) => !Number.isSafeInteger(p.linha) || !Number.isSafeInteger(p.conta))) throw new Error();
  } catch {
    return falha("Sugestões inválidas. Atualize a tela.");
  }
  if (pares.length === 0) return falha("Nenhuma sugestão para aceitar.");
  const { data, error } = await criarClienteAdmin().rpc("conciliar_linhas", { p_pares: pares, p_usuario: sessao.usuarioId });
  if (error) return falha(`Nenhuma foi conciliada: ${error.message}`);
  refresh();
  const n = Number(data ?? pares.length);
  return sucesso(n === 1 ? "1 linha conciliada." : `${n} linhas conciliadas.`);
}

export async function ignorarLinha(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  const motivo = String(formulario.get("motivo") ?? "").trim();
  if (!linha) return falha("Linha inválida.");
  if (motivo === "") return falha("Escreva o motivo antes de ignorar.");
  const { error } = await criarClienteAdmin().rpc("ignorar_linha", { p_linha_id: linha, p_motivo: motivo, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Linha ignorada e registrada na auditoria.");
}

export async function desfazerConciliacao(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  if (!linha) return falha("Linha inválida.");
  const { error } = await criarClienteAdmin().rpc("desfazer_conciliacao", { p_linha_id: linha, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Desfeito. A linha voltou para Pendentes.");
}
