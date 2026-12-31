"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { motivoDaVersao } from "@/lib/versao-do-hub";
import { criarClienteOmie } from "@/conectores/omie/cliente";
import { enviarAoOmie, textoDoResultado } from "@/omie/enviar";
import { repositorioDoEnvio } from "@/omie/repositorio-do-envio";

const CHAVE_DE_REPASSE = /^HUB-RPM-[A-Z]+-[0-9A-Z]+-\d{6}$/;
const VALOR = /^\d+(\.\d{1,2})?$/;

function lerPedido(formulario: FormData) {
  const chave = String(formulario.get("chave") ?? "");
  const valor = String(formulario.get("valor") ?? "");
  if (!CHAVE_DE_REPASSE.test(chave) || !VALOR.test(valor)) return null;
  return { chave, valor };
}

/**
 * Aprovar ou devolver o repasse de um médico numa unidade (issue 51). O banco relê o título, recusa se o valor não é o
 * que a pessoa viu, guarda a origem aprovada e grava a auditoria.
 */
async function decidir(formulario: FormData, decisao: "aprovado" | "devolvido"): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("aprovar_despesa");
  const desatualizada = await motivoDaVersao();
  if (desatualizada) return falha(desatualizada);
  const pedido = lerPedido(formulario);
  if (!pedido) return falha("Pedido inválido.");
  const motivo = decisao === "devolvido" ? String(formulario.get("motivo") ?? "").trim() : null;
  if (decisao === "devolvido" && !motivo) return falha("Escreva o motivo da devolução.");
  if (motivo && motivo.length > 500) return falha("O motivo passa de 500 caracteres.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("registrar_aprovacao_omie", {
    p_chave: pedido.chave,
    p_decisao: decisao,
    p_valor: pedido.valor,
    p_motivo: motivo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(error.message);
  refresh();
  if (mudou === false) return sucesso(decisao === "aprovado" ? "Já estava aprovado." : "Já estava devolvido com esse motivo.");
  return sucesso(decisao === "aprovado" ? "Repasse aprovado: já pode ir ao Omie." : "Repasse devolvido, com o motivo na auditoria.");
}

export async function aprovarRepasse(formulario: FormData): Promise<ResultadoDeAcao> {
  return decidir(formulario, "aprovado");
}

export async function devolverRepasse(formulario: FormData): Promise<ResultadoDeAcao> {
  return decidir(formulario, "devolvido");
}

/**
 * Envia um repasse aprovado ao Omie. O envio relê a fila no banco: sem aprovação válida para a origem de agora, o título
 * está bloqueado e não vai. Cada envio fica auditado com o usuário.
 */
export async function enviarRepasseAoOmie(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("enviar_omie");
  const desatualizada = await motivoDaVersao();
  if (desatualizada) return falha(desatualizada);
  const chave = String(formulario.get("chave") ?? "");
  if (!CHAVE_DE_REPASSE.test(chave)) return falha("Pedido inválido.");

  let resultado;
  try {
    resultado = await enviarAoOmie({
      chaves: [chave],
      repositorio: repositorioDoEnvio(criarClienteAdmin(), sessao.usuarioId),
      clienteDoApp: (app) => criarClienteOmie({ app }),
    });
  } catch (erro) {
    refresh();
    return falha(`O envio parou: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  refresh();
  const texto = textoDoResultado(resultado);
  return resultado.enviados.length === 1 ? sucesso("Repasse enviado ao Omie.") : falha(texto);
}
