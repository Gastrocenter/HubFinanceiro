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
  // Usar o assistente de leitura (issue 43, ADR-0007). Cada ferramenta revalida a permissão da tela que lê.
  | "usar_assistente"
  // Baixar as planilhas para a contabilidade montar o Omie (issue 23): só admin.
  | "preparar_omie"
  // Mandar títulos ao Omie e cancelá-los (issue 26, ADR-0006): clicar é a aprovação. Admin e financeiro.
  | "enviar_omie"
  // Conciliar, ignorar e desfazer linhas do extrato (issue 56, ADR-0009). Ver a tela segue `ver_contas`.
  | "conciliar";

const PERMISSOES: Record<Perfil, readonly Acao[]> = {
  admin: ["acessar_painel", "gerenciar_usuarios", "ver_auditoria", "revisar_cadastros", "ver_receita", "ver_repasse",
    "ver_conferencia", "resolver_pendencia", "ver_contas", "usar_assistente", "preparar_omie", "enviar_omie", "aprovar_despesa", "conciliar",
    // Decidido com o usuário em 22/12/2026 (issue 52): o admin também lança conta a pagar no Hub. Quem lançou não aprova
    // a própria conta (o banco recusa, `registrar_aprovacoes_omie`).
    "lancar_despesa"],
  financeiro: ["acessar_painel", "lancar_despesa", "pagar_despesa", "revisar_cadastros", "ver_receita", "ver_repasse",
    "ver_conferencia", "resolver_pendencia", "ver_contas", "usar_assistente", "enviar_omie", "conciliar"],
  aprovador: ["acessar_painel", "aprovar_despesa", "ver_receita", "ver_repasse", "ver_conferencia", "ver_contas",
    "usar_assistente"],
  restrito: ["acessar_painel", "ver_folha_individual"],
};

/** Um usuário pode acumular perfis; a permissão é a união dos perfis dele. */
export function temPermissao(perfis: readonly Perfil[], acao: Acao): boolean {
  return perfis.some((perfil) => PERMISSOES[perfil].includes(acao));
}

/** O nome de cada perfil na tela: menu lateral e lista de usuários falam a mesma língua. */
export const ROTULO_DO_PERFIL: Record<Perfil, string> = {
  admin: "Administrador",
  financeiro: "Financeiro",
  aprovador: "Aprovador",
  restrito: "Restrito",
};
