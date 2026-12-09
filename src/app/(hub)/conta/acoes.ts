"use server";

import { refresh } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { exigirAcesso } from "@/lib/sessao";
import { registrarAuditoria } from "@/lib/auditoria";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { limparNome, NOME_MAXIMO } from "@/admin/usuarios";
import { validarTrocaDeSenha } from "@/admin/minha-conta";

/**
 * Confere a senha atual sem mexer na sessão do navegador: um cliente à parte, sem cookie, entra e sai em seguida.
 * Erro de rede ou limite de tentativas também volta como "não confere", para não dizer mais do que precisa.
 */
async function senhaConfere(email: string, senha: string): Promise<boolean> {
  const avulso = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await avulso.auth.signInWithPassword({ email, password: senha });
  if (error || !data.session) return false;
  await avulso.auth.signOut({ scope: "local" });
  return true;
}

/** A própria pessoa troca a senha: confere a atual, grava a nova e deixa na auditoria (sem a senha). */
export async function trocarMinhaSenha(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("acessar_painel");
  const entrada = validarTrocaDeSenha({
    atual: formulario.get("atual"),
    nova: formulario.get("nova"),
    confirmacao: formulario.get("confirmacao"),
  });
  if (!entrada.ok) return falha(entrada.erro);

  if (!(await senhaConfere(sessao.email, entrada.atual))) {
    await registrarAuditoria({ usuarioId: sessao.usuarioId, acao: "senha_alteracao_recusada" });
    return falha("A senha atual não confere.");
  }

  const { error } = await criarClienteAdmin().auth.admin.updateUserById(sessao.usuarioId, { password: entrada.nova });
  if (error) {
    const fraca = error.code === "weak_password" || error.message.toLowerCase().includes("weak");
    return falha(fraca ? "O Supabase recusou a senha nova por ser fraca. Escolha outra." : `Não foi possível trocar a senha: ${error.message}`);
  }

  await registrarAuditoria({ usuarioId: sessao.usuarioId, acao: "senha_alterada", entidade: "perfis_usuarios", entidadeId: sessao.usuarioId });
  return sucesso("Senha trocada. Use a nova no próximo login.");
}

/** A própria pessoa ajusta como o Hub a chama. O admin também pode, pela tela de usuários. */
export async function trocarMeuNome(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("acessar_painel");
  const nome = limparNome(formulario.get("nome"));
  if (!nome) return falha(`Escreva o seu nome (de 2 a ${NOME_MAXIMO} letras).`);
  if (nome === sessao.nome) return sucesso("O nome já era esse.");

  const { error } = await criarClienteAdmin().auth.admin.updateUserById(sessao.usuarioId, { user_metadata: { nome } });
  if (error) return falha(`Não foi possível salvar o nome: ${error.message}`);

  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "usuario_renomeado",
    entidade: "perfis_usuarios",
    entidadeId: sessao.usuarioId,
    detalhes: { email: sessao.email, antes: sessao.nome, depois: nome },
  });
  refresh();
  return sucesso(`Nome salvo: ${nome}.`);
}
