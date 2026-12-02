export type Perfil = "admin" | "financeiro" | "aprovador" | "restrito";

export type Acao =
  | "acessar_painel"
  | "lancar_despesa"
  | "aprovar_despesa"
  | "pagar_despesa"
  | "ver_folha_individual"
  | "gerenciar_usuarios"
  | "ver_auditoria"
  | "revisar_cadastros"
  | "ver_receita"
  | "ver_repasse"
  | "ver_conferencia"
  | "resolver_pendencia"
  | "ver_contas"
  // Baixar as planilhas para a contabilidade montar o Omie (issue 23): só admin.
  | "preparar_omie";

const PERMISSOES: Record<Perfil, readonly Acao[]> = {
  admin: ["acessar_painel", "gerenciar_usuarios", "ver_auditoria", "revisar_cadastros", "ver_receita", "ver_repasse",
    "ver_conferencia", "resolver_pendencia", "ver_contas", "preparar_omie"],
  financeiro: ["acessar_painel", "lancar_despesa", "pagar_despesa", "revisar_cadastros", "ver_receita", "ver_repasse",
    "ver_conferencia", "resolver_pendencia", "ver_contas"],
  aprovador: ["acessar_painel", "aprovar_despesa", "ver_receita", "ver_repasse", "ver_conferencia", "ver_contas"],
  restrito: ["acessar_painel", "ver_folha_individual"],
};

/** Um usuário pode acumular perfis; a permissão é a união dos perfis dele. */
export function temPermissao(perfis: readonly Perfil[], acao: Acao): boolean {
  return perfis.some((perfil) => PERMISSOES[perfil].includes(acao));
}
