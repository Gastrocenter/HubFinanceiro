/**
 * Como a tela de Auditoria mostra um evento do log: a ação em português e o detalhe em uma frase, sem JSON.
 * O log guarda o nome técnico da ação e um objeto solto em `detalhes`; aqui só se traduz, nunca se grava.
 */

const ACOES: Record<string, string> = {
  login: "Entrou no Hub",
  login_falhou: "Tentativa de entrada que falhou",
  logout: "Saiu do Hub",
  acessar_painel: "Abriu o painel",
  cadastro_revisado: "Revisou um cadastro",
  pendencia_resolvida: "Resolveu uma pendência",
  categoria_criada: "Criou uma categoria",
  categoria_renomeada: "Renomeou uma categoria",
  categoria_do_item_alterada: "Mudou a categoria de um item",
  categoria_do_omie_alterada: "Mudou a categoria do Omie de um item",
  grupo_do_dre_alterado: "Mudou o grupo do DRE de um item",
  itens_sem_categoria_conferidos: "Conferiu os itens sem categoria",
  unidade_do_convenio_alterada: "Mudou a unidade de um convênio",
  pj_do_medico_alterado: "Mudou o CNPJ ou CPF de repasse de um médico",
  cadastro_do_omie_ligado: "Ligou um cadastro ao Omie",
  cadastro_criado_no_omie: "Criou um cadastro no Omie",
  departamento_do_omie_alterado: "Mudou o departamento do Omie de uma unidade",
  conta_corrente_do_omie_alterada: "Mudou a conta corrente do Omie de uma unidade",
  data_de_corte_do_omie_alterada: "Mudou a data de corte do Omie",
  envio_ao_omie_ligado: "Ligou o envio ao Omie",
  envio_ao_omie_desligado: "Desligou o envio ao Omie",
  envio_automatico_ligado: "Ligou o envio automático ao Omie",
  envio_automatico_desligado: "Desligou o envio automático ao Omie",
  envio_em_massa_pedido: "Pediu o envio em massa ao Omie",
  titulo_enviado_ao_omie: "Enviou um título ao Omie",
  titulo_cancelado_no_omie: "Cancelou um título no Omie",
  erro_no_envio_ao_omie: "Erro ao enviar ao Omie",
  planilha_omie_baixada: "Baixou uma planilha do Preparar Omie",
  planilha_exportada: "Exportou uma planilha",
  usuario_convidado: "Convidou um usuário",
  usuario_criado: "Criou um usuário",
  perfil_concedido: "Deu um perfil a um usuário",
  perfil_revogado: "Tirou um perfil de um usuário",
  usuario_desativado: "Desativou um usuário",
  usuario_reativado: "Reativou um usuário",
  usuario_renomeado: "Mudou o nome de um usuário",
  usuario_excluido: "Excluiu um usuário",
  senha_alterada: "Trocou a própria senha",
  senha_alteracao_recusada: "Errou a senha atual ao tentar trocar a senha",
  senha_redefinicao_pedida: "Pediu o link de \"Esqueceu a senha?\"",
  senha_redefinida: "Criou uma senha nova pelo link do e-mail",
  repasse_sincronizado: "Sincronizou repasses",
};

const CAMPOS: Record<string, string> = {
  app: "app",
  nome: "nome",
  item: "item",
  tipo: "tipo",
  email: "e-mail",
  perfil: "perfil",
  perfis: "perfis",
  empresa: "empresa",
  linhas: "linhas",
  natureza: "natureza",
  antes: "antes",
  depois: "depois",
  novas: "novas",
  resolvidas: "resolvidas",
  de: "de",
  ate: "até",
  justificativa: "justificativa",
  eh_medico: "é médico",
};

const APPS: Record<string, string> = { stella: "Stella Central", sabin: "Sabin" };

/** "categoria_do_item_alterada" vira "Categoria do item alterada" quando a ação ainda não tem texto próprio. */
export function rotuloDaAcao(acao: string): string {
  const conhecida = ACOES[acao];
  if (conhecida) return conhecida;
  const texto = acao.replaceAll("_", " ").trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : "—";
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function textoDoValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined) return "nenhum";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (Array.isArray(valor)) return valor.map((v) => textoDoValor(campo, v)).join(", ");
  if (typeof valor === "object") return resumir(valor as Record<string, unknown>);
  const texto = String(valor);
  if (campo === "app") return APPS[texto] ?? texto;
  const data = ISO.exec(texto);
  return data ? `${data[3]}/${data[2]}/${data[1]}` : texto;
}

function resumir(detalhes: Record<string, unknown>): string {
  return Object.entries(detalhes)
    .map(([campo, valor]) => `${CAMPOS[campo] ?? campo.replaceAll("_", " ")}: ${textoDoValor(campo, valor)}`)
    .join(" · ");
}

/** O detalhe do evento em uma frase curta; vazio quando o evento não guardou nada. */
export function resumoDoEvento(detalhes: unknown): string {
  if (detalhes === null || typeof detalhes !== "object" || Array.isArray(detalhes)) return "";
  return resumir(detalhes as Record<string, unknown>);
}

/** Quem fez: o e-mail quando o Auth ainda conhece a pessoa; sem usuário, foi o próprio sistema. */
export function quemFez(usuarioId: string | null, nomes: ReadonlyMap<string, string>): string {
  if (!usuarioId) return "Sistema";
  return nomes.get(usuarioId) || "Usuário removido";
}
