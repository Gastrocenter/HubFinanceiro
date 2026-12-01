"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { registrarAuditoria } from "@/lib/auditoria";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { Perfil } from "@/dominio/permissoes";
import {
  PERFIS,
  bloqueioDeUltimoAdmin,
  mensagemDaTrocaDePerfis,
  validarNovoUsuario,
} from "@/admin/usuarios";
import { lerUsuarios } from "@/admin/ler-usuarios";

const PERFIS_VALIDOS = PERFIS.map((p) => p.valor);

/** Os perfis marcados no formulário; o que não é perfil conhecido é descartado. */
const perfisDoFormulario = (formulario: FormData): Perfil[] =>
  [...new Set(formulario.getAll("perfis").map(String))].filter((p): p is Perfil => PERFIS_VALIDOS.includes(p as Perfil));

const ehUuid = (texto: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(texto);

/** O erro do Auth em uma frase que a pessoa entende; o resto do detalhe fica para o log do servidor. */
function mensagemDoAuth(mensagem: string | undefined, email: string): string {
  const m = (mensagem ?? "").toLowerCase();
  if (m.includes("already been registered") || m.includes("already registered") || m.includes("email_exists")) {
    return `Já existe um usuário com o e-mail ${email}. Use a lista abaixo para dar perfil a ele.`;
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "O Supabase não conseguiu enviar o convite agora (limite de e-mails). Crie com senha e entregue por fora.";
  }
  if (m.includes("invalid email") || m.includes("email address")) {
    return "O Supabase recusou esse e-mail. Confira o endereço.";
  }
  return `Não foi possível criar o usuário no login: ${mensagem ?? "erro desconhecido"}`;
}

/**
 * Cria o usuário do Hub: primeiro o login (Auth), depois os perfis. Sem perfil ele entra e cai em /sem-acesso, então
 * os perfis são obrigatórios no formulário (validarNovoUsuario). O convite manda o e-mail; com senha, o admin entrega.
 */
export async function criarUsuario(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const entrada = validarNovoUsuario({
    email: formulario.get("email"),
    modo: formulario.get("modo"),
    senha: formulario.get("senha"),
    perfis: formulario.getAll("perfis"),
  });
  if (!entrada.ok) return falha(entrada.erro);

  const db = criarClienteAdmin();
  const { data, error } =
    entrada.modo === "convite"
      ? await db.auth.admin.inviteUserByEmail(entrada.email)
      : await db.auth.admin.createUser({ email: entrada.email, password: entrada.senha!, email_confirm: true });
  if (error || !data.user) return falha(mensagemDoAuth(error?.message, entrada.email));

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

  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: entrada.modo === "convite" ? "usuario_convidado" : "usuario_criado",
    entidade: "perfis_usuarios",
    entidadeId: data.user.id,
    detalhes: { email: entrada.email, perfis: entrada.perfis },
  });

  refresh();
  return sucesso(
    entrada.modo === "convite" ? `Convite enviado para ${entrada.email}.` : `${entrada.email} criado, com senha provisória.`,
  );
}

/**
 * Troca os perfis de um usuário: o que foi marcado fica ativo, o que não foi fica desligado (a linha continua, para
 * a lista mostrar "desativado"). A função do banco confere o último administrador e grava a auditoria na mesma
 * transação — a tela pode estar aberta em duas abas.
 */
export async function salvarPerfis(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const usuarioId = String(formulario.get("usuarioId") ?? "");
  if (!ehUuid(usuarioId)) return falha("Usuário inválido.");
  const pedidos = perfisDoFormulario(formulario);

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
    if (error.message.includes("pelo menos um administrador ativo")) return falha(bloqueio ?? error.message);
    if (error.message.includes("foreign key")) return falha("Esse usuário não existe mais no login do Hub.");
    return falha(`Não foi possível salvar os perfis: ${error.message}`);
  }

  const antes = (data?.antes ?? []) as Perfil[];
  const depois = (data?.depois ?? []) as Perfil[];
  refresh();
  return sucesso(mensagemDaTrocaDePerfis(antes, depois, alvo.email));
}
