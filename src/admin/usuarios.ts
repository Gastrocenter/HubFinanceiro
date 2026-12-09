import { ROTULO_DO_PERFIL, type Perfil } from "@/dominio/permissoes";

/**
 * Tela /admin/usuarios (issue 29): as regras que decidem o que ela mostra e o que ela deixa fazer. O banco repete
 * a regra do último administrador, porque a tela pode estar aberta em duas abas.
 */

export const PERFIS: readonly { valor: Perfil; rotulo: string; descricao: string }[] = [
  { valor: "admin", rotulo: ROTULO_DO_PERFIL.admin, descricao: "Tudo, mais usuários e auditoria." },
  { valor: "financeiro", rotulo: ROTULO_DO_PERFIL.financeiro, descricao: "Contas, receita, repasses, cadastros e pendências." },
  { valor: "aprovador", rotulo: ROTULO_DO_PERFIL.aprovador, descricao: "Vê os números e aprova despesa." },
  { valor: "restrito", rotulo: ROTULO_DO_PERFIL.restrito, descricao: "Só a folha individual do próprio profissional." },
];

export const rotuloDoPerfil = (perfil: Perfil): string => ROTULO_DO_PERFIL[perfil];

/** Os perfis que existem, sem repetir e sem o que não é perfil: é o que chega do formulário. */
export function normalizarPerfis(valores: readonly unknown[]): Perfil[] {
  return [...new Set(valores.filter((v): v is Perfil => PERFIS.some((p) => p.valor === v)))];
}

/** Um usuário do Hub na lista: quem já tem login e quais perfis (só os ativos). */
export type UsuarioComPerfis = { usuarioId: string; nome: string | null; email: string; perfis: readonly Perfil[] };

/** Como o Hub chama a pessoa: o nome, e o e-mail só para quem foi criado antes de o nome existir. */
export const nomeDoUsuario = (u: { nome: string | null; email: string }): string => u.nome ?? u.email;

export const NOME_MAXIMO = 80;

/** O nome como fica gravado: sem espaço sobrando. `null` quando não serve (vazio, curto ou longo demais). */
export function limparNome(valor: unknown): string | null {
  const nome = String(valor ?? "").trim().replace(/\s+/g, " ");
  return nome.length >= 2 && nome.length <= NOME_MAXIMO ? nome : null;
}

/** O nome guardado no login (`user_metadata.nome`), se houver um que sirva. */
export const nomeDoLogin = (metadados: Record<string, unknown> | null | undefined): string | null =>
  typeof metadados?.nome === "string" ? limparNome(metadados.nome) : null;

export type LinhaDePerfil = { perfil: Perfil; ativo: boolean };

/** Sem linha nenhuma, o login existe e cai em /sem-acesso: é o erro mais comum de quem cria usuário. */
export type EstadoDoUsuario = "ativo" | "desativado" | "sem-perfil";

export function estadoDoUsuario(linhas: readonly LinhaDePerfil[]): EstadoDoUsuario {
  if (linhas.length === 0) return "sem-perfil";
  return linhas.some((l) => l.ativo) ? "ativo" : "desativado";
}

export type UsuarioDaLista = {
  usuarioId: string;
  nome: string | null;
  email: string;
  perfis: Perfil[];
  estado: EstadoDoUsuario;
  ultimoAcesso: Date | null;
};

/** Um login do Auth (`auth.admin.listUsers`), que não conhece os perfis. */
export type LoginDoAuth = { id: string; nome: string | null; email: string; ultimoAcesso: Date | null };

/** O login vem do Auth e o acesso, de `perfis_usuarios`: um não conhece o outro. */
export function montarUsuarios(
  logins: readonly LoginDoAuth[],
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
        nome: login.nome,
        email: login.email.trim().toLowerCase(),
        perfis: doUsuario.filter((l) => l.ativo).map((l) => l.perfil),
        estado: estadoDoUsuario(doUsuario),
        ultimoAcesso: login.ultimoAcesso,
      };
    })
    .sort((a, b) => nomeDoUsuario(a).localeCompare(nomeDoUsuario(b), "pt-BR"));
}

export type ModoDeCriacao = "convite" | "senha";
export type NovoUsuarioValido = { ok: true; nome: string; email: string; modo: ModoDeCriacao; senha?: string; perfis: Perfil[] };
export type NovoUsuarioInvalido = { ok: false; erro: string };

export const SENHA_MINIMA = 8;

const ehEmail = (texto: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);

/** O que o diálogo de novo usuário entrega à action, já limpo e conferido. */
export function validarNovoUsuario(entrada: {
  nome: unknown;
  email: unknown;
  modo: unknown;
  senha?: unknown;
  perfis: readonly unknown[];
}): NovoUsuarioValido | NovoUsuarioInvalido {
  if (entrada.modo !== "convite" && entrada.modo !== "senha") return { ok: false, erro: "Escolha entre convite e senha." };
  const modo: ModoDeCriacao = entrada.modo;

  const nome = limparNome(entrada.nome);
  if (!nome) return { ok: false, erro: `Escreva o nome da pessoa (de 2 a ${NOME_MAXIMO} letras).` };

  const email = String(entrada.email ?? "").trim().toLowerCase();
  if (!ehEmail(email)) return { ok: false, erro: "Escreva um e-mail válido." };

  // Sem perfil é permitido: a pessoa entra e cai em /sem-acesso, e a lista mostra "sem perfil" até o admin dar um.
  const perfis = normalizarPerfis(entrada.perfis);

  if (modo === "convite") return { ok: true, nome, email, modo, perfis };

  const senha = String(entrada.senha ?? "");
  if (senha.length < SENHA_MINIMA) return { ok: false, erro: `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.` };
  return { ok: true, nome, email, modo, senha, perfis };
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

const ORDEM_DOS_PERFIS = PERFIS.map((p) => p.valor);

const listarPerfis = (perfis: readonly Perfil[]) =>
  [...perfis].sort((a, b) => ORDEM_DOS_PERFIS.indexOf(a) - ORDEM_DOS_PERFIS.indexOf(b)).map(rotuloDoPerfil).join(", ");

/** O que o toast diz depois de salvar: o que entrou, o que saiu, ou que a pessoa ficou sem acesso. */
export function mensagemDaTrocaDePerfis(antes: readonly Perfil[], depois: readonly Perfil[], quem: string): string {
  const entraram = depois.filter((p) => !antes.includes(p));
  const sairam = antes.filter((p) => !depois.includes(p));

  if (depois.length === 0) return `${quem} ficou sem acesso ao Hub.`;
  if (antes.length === 0) return `${quem} voltou a ter acesso: ${listarPerfis(depois)}.`;
  if (entraram.length === 0 && sairam.length === 0) return "Os perfis já eram esses.";

  const partes = [
    entraram.length > 0 ? `+ ${listarPerfis(entraram)}` : "",
    sairam.length > 0 ? `− ${listarPerfis(sairam)}` : "",
  ].filter(Boolean);
  return `Perfis de ${quem}: ${partes.join("; ")}.`;
}

/**
 * Excluir um usuário: só o admin (a tela confere `gerenciar_usuarios`), nunca a si mesmo e nunca o último
 * administrador ativo. Devolve o motivo do bloqueio, ou `null` quando pode.
 */
export function bloqueioDeExclusao(usuarios: readonly UsuarioComPerfis[], alvoId: string, meuId: string): string | null {
  if (alvoId === meuId) return "Você não pode excluir o seu próprio usuário. Peça a outro administrador.";
  return bloqueioDeUltimoAdmin(usuarios, alvoId, []);
}
