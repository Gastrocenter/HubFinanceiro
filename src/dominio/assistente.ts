import { temPermissao, type Acao, type Perfil } from "./permissoes";

/**
 * O assistente do Hub (issue 43, ADR-0007): só leitura, com uma ferramenta por leitura que já existe numa tela.
 *
 * A regra de acesso é em duas camadas porque prompt não é controle de acesso: a página exige `usar_assistente`, e
 * cada ferramenta exige a mesma permissão da tela que ela lê. Quem não vê repasses não recebe a ferramenta de
 * repasse nem consegue chamá-la.
 */
export const FERRAMENTAS = [
  "onde_ir",
  "pendencias",
  "contas_em_aberto",
  "repasses_do_mes",
  "receita_do_mes",
  "indicadores_do_mes",
  "saude_das_sincronizacoes",
] as const;

export type Ferramenta = (typeof FERRAMENTAS)[number];

/** A permissão de dados que cada ferramenta exige. `null` = basta `usar_assistente`. */
const EXIGE: Record<Ferramenta, Acao | null> = {
  onde_ir: null,
  pendencias: "ver_conferencia",
  contas_em_aberto: "ver_contas",
  repasses_do_mes: "ver_repasse",
  receita_do_mes: "ver_receita",
  indicadores_do_mes: "ver_contas",
  saude_das_sincronizacoes: "ver_conferencia",
};

/** O nome da tela que a ferramenta consultou: é o rodapé discreto "Consultou: …" da resposta. */
export const ROTULO_DA_FERRAMENTA: Record<Ferramenta, string> = {
  onde_ir: "Telas do Hub",
  pendencias: "Conferência",
  contas_em_aberto: "Contas a pagar/receber",
  repasses_do_mes: "Repasses",
  receita_do_mes: "Receita",
  indicadores_do_mes: "Indicadores",
  saude_das_sincronizacoes: "Sincronizações",
};

/** Quantas perguntas cada usuário pode mandar por hora (issue 43, D-13). */
export const LIMITE_DE_PERGUNTAS_POR_HORA = 30;

export function podeUsarFerramenta(perfis: readonly Perfil[], ferramenta: Ferramenta): boolean {
  const acao = EXIGE[ferramenta];
  if (acao === null) return temPermissao(perfis, "usar_assistente");
  return temPermissao(perfis, acao);
}

/** As ferramentas que este perfil recebe: as demais nem são enviadas ao modelo. */
export function ferramentasPara(perfis: readonly Perfil[]): Ferramenta[] {
  return FERRAMENTAS.filter((ferramenta) => podeUsarFerramenta(perfis, ferramenta));
}

/** O nome vindo do modelo (ou de um teste) só vira ferramenta se estiver na lista. */
export function ehFerramenta(nome: string): nome is Ferramenta {
  return (FERRAMENTAS as readonly string[]).includes(nome);
}
