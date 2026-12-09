import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { decidirAcesso, type Sessao } from "@/dominio/acesso";
import { nomeDoLogin } from "@/admin/usuarios";
import type { Acao, Perfil } from "@/dominio/permissoes";
import { criarClienteAdmin } from "./supabase/admin";
import { criarClienteServidor } from "./supabase/servidor";

/** `nome` é `null` para quem foi criado antes de o Hub pedir o nome (issue 29). */
export type SessaoComEmail = Sessao & { email: string; nome: string | null };

/**
 * Uma leitura por requisição: o layout do Hub (menu) e a página (exigirAcesso) dividem o mesmo resultado.
 * `cache` do React vale só dentro da requisição; não guarda sessão entre usuários.
 */
export const carregarSessao = cache(async (): Promise<SessaoComEmail | null> => {
  // A sessão é sempre da requisição: o Supabase compara o token com `Date.now()`, que o Next não aceita no
  // pré-carregamento parcial (erro "unstable value Date.now()" em /cadastros e /repasses). Fica para a requisição.
  await connection();
  const supabase = await criarClienteServidor();
  // getUser valida o token no servidor do Supabase; não confiar só no cookie.
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  const { data: linhas, error } = await criarClienteAdmin()
    .from("perfis_usuarios")
    .select("perfil")
    .eq("usuario_id", data.user.id)
    .eq("ativo", true);
  if (error) throw new Error(`Falha ao carregar perfis: ${error.message}`);

  const perfis = (linhas ?? []).map((l) => l.perfil as Perfil);
  return { usuarioId: data.user.id, email: data.user.email ?? "", nome: nomeDoLogin(data.user.user_metadata), perfis, ativo: perfis.length > 0 };
});

/** Guard das páginas: devolve a sessão ou redireciona. A decisão vem da regra testada em dominio/acesso. */
export async function exigirAcesso(acao: Acao): Promise<SessaoComEmail> {
  const sessao = await carregarSessao();
  const decisao = decidirAcesso(sessao, acao);
  if (decisao.tipo === "redirecionar") redirect(decisao.para);
  if (decisao.tipo === "negado" || !sessao) redirect("/sem-acesso");
  return sessao;
}
