"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { exigirAcesso } from "@/lib/sessao";
import { registrarAuditoria } from "@/lib/auditoria";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { Perfil } from "@/dominio/permissoes";
import {
  bloqueioDeExclusao,
  bloqueioDeUltimoAdmin,
  limparNome,
  mensagemDaTrocaDePerfis,
  nomeDoUsuario,
  NOME_MAXIMO,
  normalizarPerfis,
  validarNovoUsuario,
} from "@/admin/usuarios";
import { lerUsuarios } from "@/admin/ler-usuarios";

/** O endereço do Hub nesta requisição, para o convite cair na tela que define a senha. Sem ele, vale a Site URL. */
async function enderecoDoConvite(): Promise<string | undefined> {
  const cabecalhos = await headers();
  const host = cabecalhos.get("x-forwarded-host") ?? cabecalhos.get("host");
  if (!host) return undefined;
  const protocolo = cabecalhos.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}/convite`;
}

/** `raise ... using errcode` da migration: o Hub não pode ficar sem administrador ativo. */
const CODIGO_ULTIMO_ADMIN = "HUB01";

const ehUuid = (texto: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(texto);

/** O erro do Auth em uma frase que a pessoa entende. O código é do próprio Supabase; o texto é o reserva. */
function mensagemDoAuth(erro: { code?: string; message?: string } | null, email: string): string {
  const codigo = erro?.code ?? "";
  const m = (erro?.message ?? "").toLowerCase();
  if (codigo === "email_exists" || codigo === "user_already_exists" || m.includes("already been registered")) {
    return `Já existe um usuário com o e-mail ${email}. Use a lista abaixo para dar perfil a ele.`;
  }
  if (codigo === "over_email_send_rate_limit" || codigo === "over_request_rate_limit" || m.includes("rate limit")) {
    return "O Supabase não conseguiu enviar o convite agora (limite de e-mails). Crie com senha e entregue você mesmo.";
  }
  if (codigo === "validation_failed" || m.includes("invalid email")) {
    return "O Supabase recusou esse e-mail. Confira o endereço.";
  }
  return `Não foi possível criar o usuário no login: ${erro?.message ?? "erro desconhecido"}`;
}

/**
 * Cria o usuário do Hub: primeiro o login (Auth), depois os perfis. Sem perfil ele entra e cai em /sem-acesso, e a
 * lista mostra "sem perfil" até alguém dar um. O convite manda o e-mail; com senha, o admin entrega.
 */
export async function criarUsuario(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const entrada = validarNovoUsuario({
    nome: formulario.get("nome"),
    email: formulario.get("email"),
    modo: formulario.get("modo"),
    senha: formulario.get("senha"),
    perfis: formulario.getAll("perfis"),
  });
  if (!entrada.ok) return falha(entrada.erro);

  const db = criarClienteAdmin();
  const { data, error } =
    entrada.modo === "convite"
      ? await db.auth.admin.inviteUserByEmail(entrada.email, { redirectTo: await enderecoDoConvite(), data: { nome: entrada.nome } })
      : await db.auth.admin.createUser({
          email: entrada.email,
          password: entrada.senha!,
          email_confirm: true,
          user_metadata: { nome: entrada.nome },
        });
  if (error || !data.user) return falha(mensagemDoAuth(error, entrada.email));

  // Audita a criação antes dos perfis: se a segunda etapa falhar, o login criado não fica sem rastro.
  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: entrada.modo === "convite" ? "usuario_convidado" : "usuario_criado",
    entidade: "perfis_usuarios",
    entidadeId: data.user.id,
    detalhes: { nome: entrada.nome, email: entrada.email, perfis: entrada.perfis },
  });

  const { error: erroDosPerfis } = await db.rpc("definir_perfis_do_usuario", {
    p_usuario: data.user.id,
    p_perfis: entrada.perfis,
    p_ator: sessao.usuarioId,
  });
  if (erroDosPerfis) {
    // O login já existe: a pessoa aparece na lista como "sem perfil" e o admin resolve por lá.
    refresh();
    return falha(`O login foi criado, mas os perfis não foram gravados: ${erroDosPerfis.message}`);
  }

  refresh();
  const feito =
    entrada.modo === "convite"
      ? `Convite enviado para ${entrada.nome} (${entrada.email}).`
      : `${entrada.nome} criado, com senha provisória.`;
  return sucesso(
    entrada.perfis.length === 0
      ? `${feito} Falta dar um perfil: sem ele, a pessoa entra mas não abre nenhuma tela.`
      : feito,
  );
}

/** Aplica os perfis pedidos: confere a regra do último admin na tela, chama a função do banco e devolve o que mudou. */
async function definirPerfis(usuarioId: string, pedidos: Perfil[]): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  if (!ehUuid(usuarioId)) return falha("Usuário inválido.");

  const usuarios = await lerUsuarios();
  const alvo = usuarios.find((u) => u.usuarioId === usuarioId);
  if (!alvo) return falha("Esse usuário não existe mais no login do Hub.");

  const bloqueio = bloqueioDeUltimoAdmin(usuarios, usuarioId, pedidos);
  if (bloqueio) return falha(bloqueio);

  const { data, error } = await criarClienteAdmin().rpc("definir_perfis_do_usuario", {
    p_usuario: usuarioId,
    p_perfis: pedidos,
    p_ator: sessao.usuarioId,
  });
  if (error) {
    // O código vem do `raise exception` da migration; o texto pode mudar sem quebrar a tela.
    if (error.code === CODIGO_ULTIMO_ADMIN) {
      return falha(bloqueio ?? "O Hub precisa de pelo menos um administrador ativo.");
    }
    if (error.code === "23503") return falha("Esse usuário não existe mais no login do Hub.");
    return falha(`Não foi possível salvar os perfis: ${error.message}`);
  }

  const antes = (data?.antes ?? []) as Perfil[];
  const depois = (data?.depois ?? []) as Perfil[];
  refresh();
  return sucesso(mensagemDaTrocaDePerfis(antes, depois, nomeDoUsuario(alvo)));
}

/**
 * Troca os perfis de um usuário: o que foi marcado fica ativo, o que não foi fica desligado (a linha continua, para
 * a lista mostrar "desativado"). A função do banco confere o último administrador e grava a auditoria na mesma
 * transação — a tela pode estar aberta em duas abas.
 */
export async function salvarPerfis(formulario: FormData): Promise<ResultadoDeAcao> {
  return definirPerfis(String(formulario.get("usuarioId") ?? ""), normalizarPerfis(formulario.getAll("perfis")));
}

/** Desliga todos os perfis: o login continua, mas a pessoa cai em /sem-acesso no próximo clique. */
export async function desativarUsuario(formulario: FormData): Promise<ResultadoDeAcao> {
  return definirPerfis(String(formulario.get("usuarioId") ?? ""), []);
}

/**
 * Dá ou troca o nome de um usuário. Fica no próprio login (`user_metadata.nome`), sem tabela nova: é por ele que o Hub
 * chama a pessoa na lista, no menu e na auditoria.
 */
export async function renomearUsuario(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const usuarioId = String(formulario.get("usuarioId") ?? "");
  if (!ehUuid(usuarioId)) return falha("Usuário inválido.");
  const nome = limparNome(formulario.get("nome"));
  if (!nome) return falha(`Escreva o nome da pessoa (de 2 a ${NOME_MAXIMO} letras).`);

  const alvo = (await lerUsuarios()).find((u) => u.usuarioId === usuarioId);
  if (!alvo) return falha("Esse usuário não existe mais no login do Hub.");
  if (alvo.nome === nome) return sucesso("O nome já era esse.");

  const { error } = await criarClienteAdmin().auth.admin.updateUserById(usuarioId, { user_metadata: { nome } });
  if (error) return falha(`Não foi possível salvar o nome: ${error.message}`);

  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "usuario_renomeado",
    entidade: "perfis_usuarios",
    entidadeId: usuarioId,
    detalhes: { email: alvo.email, antes: alvo.nome, depois: nome },
  });
  refresh();
  return sucesso(`Nome salvo: ${nome}.`);
}

/**
 * Exclui o usuário: tira os perfis (pela função do banco, que confere o último admin e audita) e apaga o login com a
 * exclusão suave do Supabase. O login deixa de existir para entrar e o e-mail fica livre para um cadastro novo, mas o
 * registro continua: a auditoria (só aceita inserção) e as pendências resolvidas seguem apontando para quem fez.
 */
export async function excluirUsuario(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const usuarioId = String(formulario.get("usuarioId") ?? "");
  if (!ehUuid(usuarioId)) return falha("Usuário inválido.");

  const usuarios = await lerUsuarios();
  const alvo = usuarios.find((u) => u.usuarioId === usuarioId);
  if (!alvo) return falha("Esse usuário não existe mais no login do Hub.");
  const bloqueio = bloqueioDeExclusao(usuarios, usuarioId, sessao.usuarioId);
  if (bloqueio) return falha(bloqueio);

  const db = criarClienteAdmin();
  if (alvo.perfis.length > 0) {
    const { error } = await db.rpc("definir_perfis_do_usuario", { p_usuario: usuarioId, p_perfis: [], p_ator: sessao.usuarioId });
    if (error) {
      if (error.code === CODIGO_ULTIMO_ADMIN) return falha("O Hub precisa de pelo menos um administrador ativo.");
      return falha(`Não foi possível tirar os perfis antes de excluir: ${error.message}`);
    }
  }

  // Audita antes de apagar: se o Supabase falhar, fica o rastro de que a pessoa já perdeu o acesso.
  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "usuario_excluido",
    entidade: "perfis_usuarios",
    entidadeId: usuarioId,
    detalhes: { nome: alvo.nome, email: alvo.email, perfis: alvo.perfis },
  });

  const { error } = await db.auth.admin.deleteUser(usuarioId, true);
  refresh();
  if (error) return falha(`Os perfis foram tirados, mas o login não foi excluído: ${error.message}`);
  return sucesso(`${nomeDoUsuario(alvo)} foi excluído do Hub.`);
}
