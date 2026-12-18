"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { registrarAuditoria } from "@/lib/auditoria";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type EstadoLogin = { erro?: string };

export async function entrar(_anterior: EstadoLogin, formulario: FormData): Promise<EstadoLogin> {
  const email = String(formulario.get("email") ?? "").trim();
  const senha = String(formulario.get("senha") ?? "");
  if (!email || !senha) return { erro: "Informe e-mail e senha." };

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });

  if (error || !data.user) {
    await registrarAuditoria({ acao: "login_falhou", detalhes: { email } });
    return { erro: "E-mail ou senha inválidos." };
  }

  await registrarAuditoria({ usuarioId: data.user.id, acao: "login" });
  redirect("/dashboard");
}

export async function sair(): Promise<void> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  await supabase.auth.signOut();
  if (data.user) await registrarAuditoria({ usuarioId: data.user.id, acao: "logout" });
  redirect("/login");
}

export type EstadoRecuperacao = { enviado?: boolean; erro?: string };

/** O endereço do Hub nesta requisição: o link do e-mail volta para a tela que define a senha nova. */
async function enderecoDaRedefinicao(): Promise<string | undefined> {
  const cabecalhos = await headers();
  const host = cabecalhos.get("x-forwarded-host") ?? cabecalhos.get("host");
  if (!host) return undefined;
  const protocolo = cabecalhos.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}/login/redefinir`;
}

/**
 * "Esqueceu a senha?": pede ao Supabase o e-mail com o link de redefinição. A resposta é sempre a mesma, exista ou não
 * o e-mail, para a tela não servir de consulta de quem tem acesso. O link usa o fluxo implícito (token no endereço),
 * como o convite: abre em qualquer navegador, não só no que pediu.
 */
export async function pedirRedefinicao(_anterior: EstadoRecuperacao, formulario: FormData): Promise<EstadoRecuperacao> {
  const email = String(formulario.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: "Escreva um e-mail válido." };

  const avulso = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
  const { error } = await avulso.auth.resetPasswordForEmail(email, { redirectTo: await enderecoDaRedefinicao() });
  await registrarAuditoria({ acao: "senha_redefinicao_pedida", detalhes: { email, falhou: Boolean(error) } });

  const limite = error && (error.code?.includes("rate_limit") || error.message.toLowerCase().includes("rate limit"));
  if (limite) return { erro: "Muitos pedidos seguidos. Espere alguns minutos e tente de novo." };
  return { enviado: true };
}

/** Depois que a pessoa define a senha nova pelo link do e-mail: deixa na auditoria, com a sessão que o link abriu. */
export async function registrarSenhaRedefinida(): Promise<void> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (data.user) await registrarAuditoria({ usuarioId: data.user.id, acao: "senha_redefinida" });
}
