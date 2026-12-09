import "server-only";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { Perfil } from "@/dominio/permissoes";
import { montarUsuarios, type LoginDoAuth, type UsuarioDaLista } from "./usuarios";

const POR_PAGINA = 200;
const MAXIMO_DE_PAGINAS = 50;

type LinhaDePerfilDoBanco = { usuario_id: string; perfil: Perfil; ativo: boolean };

/** O Auth pagina; a clínica tem dezenas de usuários, mas o laço evita perder o último que passou da página. */
async function lerLogins(): Promise<LoginDoAuth[]> {
  const db = criarClienteAdmin();
  const logins: LoginDoAuth[] = [];
  for (let pagina = 1; pagina <= MAXIMO_DE_PAGINAS; pagina++) {
    const { data, error } = await db.auth.admin.listUsers({ page: pagina, perPage: POR_PAGINA });
    if (error) throw new Error(`ler usuários do Auth: ${error.message}`);
    const usuarios = data?.users ?? [];
    for (const u of usuarios) {
      logins.push({ id: u.id, email: u.email ?? "", ultimoAcesso: u.last_sign_in_at ? new Date(u.last_sign_in_at) : null });
    }
    if (usuarios.length < POR_PAGINA) break;
  }
  return logins;
}

/** O e-mail de cada usuário do Auth, pelo id: a Auditoria mostra quem fez em vez do id. */
export async function lerEmailsDosUsuarios(): Promise<Map<string, string>> {
  return new Map((await lerLogins()).map((l) => [l.id, l.email]));
}

/**
 * Tudo o que a tela de usuários mostra: o login (Auth) de um lado, os perfis (`perfis_usuarios`) do outro.
 * Desligar o perfil não apaga a linha, então "desativado" continua visível na lista.
 */
export async function lerUsuarios(): Promise<UsuarioDaLista[]> {
  const db = criarClienteAdmin();
  const [linhas, logins] = await Promise.all([
    lerTudo<LinhaDePerfilDoBanco>(
      (de, ate) =>
        db.from("perfis_usuarios").select("usuario_id, perfil, ativo").order("usuario_id").order("perfil").range(de, ate),
      "ler perfis de usuário",
    ),
    lerLogins(),
  ]);
  return montarUsuarios(logins, linhas);
}
