import type { Perfil } from "@/dominio/permissoes";

/**
 * Tela /admin/usuarios (issue 29): as regras que decidem o que ela mostra e o que ela deixa fazer. O banco repete
 * a regra do último administrador, porque a tela pode estar aberta em duas abas.
 */

export const PERFIS: readonly { valor: Perfil; rotulo: string; descricao: string }[] = [
  { valor: "admin", rotulo: "Administrador", descricao: "Tudo, mais usuários e auditoria." },
  { valor: "financeiro", rotulo: "Financeiro", descricao: "Contas, receita, repasses, cadastros e pendências." },
  { valor: "aprovador", rotulo: "Aprovador", descricao: "Vê os números e aprova despesa." },
  { valor: "restrito", rotulo: "Restrito", descricao: "Só a folha individual do próprio profissional." },
];

const PERFIS_VALIDOS = PERFIS.map((p) => p.valor);

export const rotuloDoPerfil = (perfil: Perfil): string => PERFIS.find((p) => p.valor === perfil)?.rotulo ?? perfil;

/** Um usuário do Hub na lista: quem já tem login e quais perfis (só os ativos). */
export type UsuarioComPerfis = { usuarioId: string; email: string; perfis: readonly Perfil[] };

export type LinhaDePerfil = { perfil: Perfil; ativo: boolean };

/** Sem linha nenhuma, o login existe e cai em /sem-acesso: é o erro mais comum de quem cria usuário. */
export type EstadoDoUsuario = "ativo" | "desativado" | "sem-perfil";

export function estadoDoUsuario(linhas: readonly LinhaDePerfil[]): EstadoDoUsuario {
  if (linhas.length === 0) return "sem-perfil";
  return linhas.some((l) => l.ativo) ? "ativo" : "desativado";
}

export type UsuarioDaLista = {
  usuarioId: string;
  email: string;
  perfis: Perfil[];
  estado: EstadoDoUsuario;
  ultimoAcesso: Date | null;
};

/** O login vem do Auth (`auth.admin.listUsers`) e o acesso, de `perfis_usuarios`: um não conhece o outro. */
export function montarUsuarios(
  logins: readonly { id: string; email: string; ultimoAcesso: Date | null }[],
  linhas: readonly { usuario_id: string; perfil: Perfil; ativo: boolean }[],
): UsuarioDaLista[] {
  const porUsuario = new Map<string, LinhaDePerfil[]>();
  for (const l of linhas) {
    const doUsuario = porUsuario.get(l.usuario_id) ?? [];
    doUsuario.push({ perfil: l.perfil, ativo: l.ativo });
    porUsuario.set(l.usuario_id, doUsuario);
  }

  return logins
    .map((login) => {
      const doUsuario = porUsuario.get(login.id) ?? [];
      return {
        usuarioId: login.id,
        email: login.email.trim().toLowerCase(),
        perfis: doUsuario.filter((l) => l.ativo).map((l) => l.perfil),
        estado: estadoDoUsuario(doUsuario),
        ultimoAcesso: login.ultimoAcesso,
      };
    })
    .sort((a, b) => a.email.localeCompare(b.email, "pt-BR"));
}

export type ModoDeCriacao = "convite" | "senha";
export type NovoUsuarioValido = { ok: true; email: string; modo: ModoDeCriacao; senha?: string; perfis: Perfil[] };
export type NovoUsuarioInvalido = { ok: false; erro: string };

export const SENHA_MINIMA = 8;

const ehEmail = (texto: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);

/** O que o diálogo de novo usuário entrega à action, já limpo e conferido. */
export function validarNovoUsuario(entrada: {
  email: unknown;
  modo: unknown;
  senha?: unknown;
  perfis: readonly unknown[];
}): NovoUsuarioValido | NovoUsuarioInvalido {
  if (entrada.modo !== "convite" && entrada.modo !== "senha") return { ok: false, erro: "Escolha entre convite e senha." };
  const modo: ModoDeCriacao = entrada.modo;

  const email = String(entrada.email ?? "").trim().toLowerCase();
  if (!ehEmail(email)) return { ok: false, erro: "Escreva um e-mail válido." };

  const perfis = [...new Set(entrada.perfis.filter((p): p is Perfil => PERFIS_VALIDOS.includes(p as Perfil)))];
  if (perfis.length === 0) return { ok: false, erro: "Escolha pelo menos um perfil." };

  if (modo === "convite") return { ok: true, email, modo, perfis };

  const senha = String(entrada.senha ?? "");
  if (senha.length < SENHA_MINIMA) return { ok: false, erro: `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.` };
  return { ok: true, email, modo, senha, perfis };
}

/**
 * A regra do último administrador: o Hub não pode ficar sem ninguém que abra /admin. Devolve o motivo do bloqueio,
 * ou `null` quando a troca pode acontecer.
 */
export function bloqueioDeUltimoAdmin(
  usuarios: readonly UsuarioComPerfis[],
  alvoId: string,
  novosPerfis: readonly Perfil[],
): string | null {
  const alvo = usuarios.find((u) => u.usuarioId === alvoId);
  if (!alvo || !alvo.perfis.includes("admin") || novosPerfis.includes("admin")) return null;

  const outrosAdmins = usuarios.filter((u) => u.usuarioId !== alvoId && u.perfis.includes("admin"));
  return outrosAdmins.length === 0
    ? "Este é o último administrador ativo. Dê o perfil de administrador a outra pessoa antes de tirar o seu."
    : null;
}

const lista = (perfis: readonly Perfil[]) =>
  [...perfis].sort((a, b) => PERFIS_VALIDOS.indexOf(a) - PERFIS_VALIDOS.indexOf(b)).map(rotuloDoPerfil).join(", ");

/** O que o toast diz depois de salvar: o que entrou, o que saiu, ou que a pessoa ficou sem acesso. */
export function mensagemDaTrocaDePerfis(antes: readonly Perfil[], depois: readonly Perfil[], email: string): string {
  const entraram = depois.filter((p) => !antes.includes(p));
  const sairam = antes.filter((p) => !depois.includes(p));

  if (depois.length === 0) return `${email} ficou sem acesso ao Hub.`;
  if (antes.length === 0) return `${email} voltou a ter acesso: ${lista(depois)}.`;
  if (entraram.length === 0 && sairam.length === 0) return "Os perfis já eram esses.";

  const partes = [
    entraram.length > 0 ? `+ ${lista(entraram)}` : "",
    sairam.length > 0 ? `− ${lista(sairam)}` : "",
  ].filter(Boolean);
  return `Perfis de ${email}: ${partes.join("; ")}.`;
}
