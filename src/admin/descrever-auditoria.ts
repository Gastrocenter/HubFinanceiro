import { numeroDaConta } from "@/conferencia/classificar-pendencia";
import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import type { Perfil } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { PERFIS, rotuloDoPerfil } from "./usuarios";

/**
 * Como a tela de Auditoria mostra um evento do log: o que a pessoa fez, em quê, e os detalhes com nome em português
 * (issue 59). O log guarda o nome técnico da ação e um objeto solto em `detalhes`; aqui só se traduz, nunca se grava.
 */

const ACOES: Record<string, string> = {
  login: "Entrou no Hub",
  login_falhou: "Tentativa de entrada que falhou",
  logout: "Saiu do Hub",
  acessar_painel: "Abriu o painel",
  assistente_pergunta: "Perguntou ao assistente",
  cadastro_revisado: "Revisou um cadastro",
  cadastro_criado: "Chegou um cadastro novo do ProDoctor",
  cadastro_sumiu: "Um cadastro saiu do ProDoctor",
  pendencia_resolvida: "Resolveu uma pendência",
  categoria_criada: "Criou uma categoria",
  categoria_renomeada: "Renomeou uma categoria",
  categoria_do_item_alterada: "Mudou a categoria de um item",
  categoria_do_omie_alterada: "Mudou a categoria do Omie de um item",
  grupo_do_dre_alterado: "Mudou o grupo do DRE de um item",
  itens_sem_categoria_conferidos: "Procurou itens sem categoria",
  itens_sem_grupo_do_dre_conferidos: "Procurou itens sem grupo do DRE",
  convenios_sem_unidade_conferidos: "Procurou convênios sem unidade",
  de_para_do_omie_conferido: "Procurou o que falta ligar ao Omie",
  unidade_do_convenio_alterada: "Mudou a unidade de um convênio",
  pj_do_medico_alterado: "Mudou o CNPJ ou CPF de repasse de um médico",
  cadastro_do_omie_ligado: "Ligou um cadastro ao Omie",
  cadastro_criado_no_omie: "Criou um cadastro no Omie",
  departamento_do_omie_alterado: "Mudou o departamento do Omie de uma unidade",
  conta_corrente_do_omie_alterada: "Mudou a conta de pagamento ou de recebimento de uma unidade no Omie",
  data_de_corte_do_omie_alterada: "Mudou a data de corte do Omie",
  envio_ao_omie_ligado: "Ligou o envio ao Omie",
  envio_ao_omie_desligado: "Desligou o envio ao Omie",
  envio_automatico_ligado: "Ligou o envio automático ao Omie",
  envio_automatico_desligado: "Desligou o envio automático ao Omie",
  envio_em_massa_pedido: "Pediu o envio em massa ao Omie",
  titulo_enviado_ao_omie: "Enviou uma conta ao Omie",
  titulo_cancelado_no_omie: "Cancelou uma conta no Omie",
  titulo_excluido_no_omie: "Conta excluída no Omie voltou a poder ser enviada",
  erro_no_envio_ao_omie: "Erro ao enviar ao Omie",
  conta_aprovada: "Aprovou uma conta",
  conta_lancada: "Lançou uma conta no Hub",
  conta_editada: "Mudou uma conta lançada no Hub",
  conta_excluida: "Excluiu uma conta lançada no Hub",
  planilha_omie_baixada: "Baixou uma planilha do Preparar Omie",
  planilha_exportada: "Exportou uma planilha",
  extrato_em_pdf: "Baixou o extrato de repasse em PDF",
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
  senha_redefinicao_pedida: "Pediu o link de “Esqueceu a senha?”",
  senha_redefinida: "Criou uma senha nova pelo link do e-mail",
  repasse_sincronizado: "Buscou os repasses no ProDoctor",
  receita_sincronizada: "Buscou a receita no ProDoctor",
  contas_sincronizadas: "Buscou as contas no ProDoctor",
  plano_financeiro_sincronizado: "Buscou o plano financeiro no ProDoctor",
};

/** Os campos que a pessoa entende. O que não está aqui (código, resposta do Omie) só aparece em "Dados técnicos". */
const CAMPOS: Record<string, string> = {
  nome: "Nome",
  item: "Item do plano",
  descricao: "Descrição",
  fornecedor: "Fornecedor",
  medico: "Médico",
  cliente: "Cliente ou fornecedor",
  pergunta: "Pergunta",
  email: "E-mail",
  perfil: "Perfil",
  perfis: "Perfis",
  tipo: "Tipo",
  natureza: "Natureza",
  chave: "Conta",
  documento: "Documento",
  valor: "Valor",
  vencimento: "Vencimento",
  competencia: "Competência",
  parcelas: "Parcelas",
  unidade: "Unidade",
  app: "App do Omie",
  mes: "Mês",
  de: "De",
  ate: "Até",
  regime: "Regime",
  linhas: "Linhas",
  gravados: "Registros gravados",
  sumiram: "Apagados no ProDoctor",
  voltaram: "Voltaram ao ProDoctor",
  novas: "Pendências novas",
  resolvidas: "Pendências fechadas",
  pendencias_novas: "Pendências novas",
  pendencias_resolvidas: "Pendências fechadas",
  cpf: "CPF",
  cnpj: "CNPJ",
  razao_social: "Nome de quem recebe",
  eh_medico: "É médico",
  motivo: "Motivo",
  justificativa: "Justificativa",
  erro: "Erro",
  antes: "Antes",
  depois: "Depois",
};

const UNIDADES: Record<string, string> = { stella: "Stella Central", sabin: "Sabin", todas: "Todas" };
const NATUREZAS: Record<string, string> = { pagar: "a pagar", receber: "a receber" };
const REGIMES: Record<string, string> = { competencia: "competência", caixa: "caixa" };

type Objeto = Record<string, unknown>;
export type EventoDoLog = { acao: string; entidade: string | null; entidade_id: string | null; detalhes: unknown };

/** Os nomes que o log não guarda, só o código. Quem lê a tela busca (`codigosDoEvento`) e passa aqui. */
export type NomesDaAuditoria = {
  usuarios: ReadonlyMap<string, string>;
  /** `tipo|codigo` do ProDoctor → nome. */
  cadastros: ReadonlyMap<string, string>;
  /** `app|codigo` do Omie → descrição. */
  omie: ReadonlyMap<string, string>;
};

/** O motivo do Omie sem o que é de programador: "Omie respondeu 500 em UpsertCliente: ERROR: … (SOAP-ENV:Client-9037)". */
const semJargao = (erro: string) => erro.replace(/Omie respondeu \d+ em \w+: (ERROR: )?/g, "").replace(/\s*\(SOAP-[^)]*\)/g, "");

const ehObjeto = (v: unknown): v is Objeto => v !== null && typeof v === "object" && !Array.isArray(v);
const comoObjeto = (v: unknown): Objeto => (ehObjeto(v) ? v : {});
const comoTexto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const legivel = (t: string) => {
  const texto = t.replaceAll("_", " ").trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : "—";
};

/** "categoria_do_item_alterada" vira "Categoria do item alterada" quando a ação ainda não tem texto próprio. */
export const rotuloDaAcao = (acao: string): string => ACOES[acao] ?? legivel(acao);

const CODIGO_DO_OMIE = /^\d+(\.\d+)*$/;

/** Os códigos do Omie citados num evento, para buscar os nomes de uma vez. */
export function codigosDoEvento(detalhes: unknown): { app: string; codigo: string }[] {
  const d = comoObjeto(detalhes);
  const app = comoTexto(d.app);
  if (!app) return [];
  return [d.antes, d.depois].filter((v): v is string => typeof v === "string" && CODIGO_DO_OMIE.test(v)).map((codigo) => ({ app, codigo }));
}

function textoDoValor(campo: string, valor: unknown, app: string | null, nomes: NomesDaAuditoria): string {
  if (valor === null || valor === undefined || valor === "") return "nenhum";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (Array.isArray(valor)) return valor.map((v) => textoDoValor(campo, v, app, nomes)).join(", ") || "nenhum";
  if (ehObjeto(valor)) return "";
  const t = String(valor);
  if (campo === "app" || campo === "unidade") return UNIDADES[t] ?? t;
  if (campo === "natureza") return NATUREZAS[t] ?? t;
  if (campo === "regime") return REGIMES[t] ?? t;
  if (campo === "valor") return /^-?\d+(\.\d+)?$/.test(t) ? formatarReais(t) : t;
  if (campo === "chave") return numeroDaConta(t);
  if (campo === "cliente") return t.split("|").at(-1)!;
  if (campo === "item") return t.replace(/^(pagar|receber):/, "");
  if (campo === "erro") return semJargao(t);
  if (campo === "perfil" || campo === "perfis") return PERFIS.some((p) => p.valor === t) ? rotuloDoPerfil(t as Perfil) : t;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return formatarData(t);
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) return rotuloDoMes(t);
  if (campo === "antes" || campo === "depois") {
    if (UNIDADES[t]) return UNIDADES[t];
    if (t === "nao_se_aplica") return "Não se aplica";
    if (app && CODIGO_DO_OMIE.test(t)) return nomes.omie.get(`${app}|${t}`) ?? `código ${t}`;
    if (/^[a-z]+(_[a-z]+)+$/.test(t)) return legivel(t);
  }
  return t;
}

/** O que mudou, em uma frase. Ligar e desligar já estão no nome da ação. */
function mudanca(d: Objeto, app: string | null, nomes: NomesDaAuditoria): string | null {
  if (!("antes" in d) && !("depois" in d)) return null;
  const simples = (v: unknown) => v === null || v === undefined || typeof v === "string";
  if (!simples(d.antes) || !simples(d.depois)) return null;
  const antes = comoTexto(d.antes) && textoDoValor("antes", d.antes, app, nomes);
  const depois = comoTexto(d.depois) && textoDoValor("depois", d.depois, app, nomes);
  if (antes && depois) return `de “${antes}” para “${depois}”`;
  if (depois) return `agora “${depois}”`;
  return antes ? `era “${antes}”, agora nenhum` : null;
}

const quantos = (v: unknown, um: string, varios: string) => (typeof v === "number" && v > 0 ? `${v} ${v === 1 ? um : varios}` : null);

/** Em quê a ação mexeu: "Sobreaviso Enfermagem · agora “Despesa com pessoal”". Vazio quando não há o que dizer. */
export function alvoDoEvento({ entidade, entidade_id, detalhes }: EventoDoLog, nomes: NomesDaAuditoria): string {
  const d = comoObjeto(detalhes);
  const depois = comoObjeto(d.depois);
  const app = comoTexto(d.app);
  const texto = (campo: string, valor: unknown) => (comoTexto(valor) ? textoDoValor(campo, valor, app, nomes) : null);
  const nome =
    comoTexto(d.nome) ??
    comoTexto(d.pergunta) ??
    comoTexto(d.fornecedor) ??
    comoTexto(d.item) ??
    texto("cliente", depois.cliente) ??
    comoTexto(d.medico) ??
    comoTexto(depois.razao_social) ??
    (entidade === "perfis_usuarios" && entidade_id ? nomes.usuarios.get(entidade_id) : null) ??
    (entidade && entidade_id ? nomes.cadastros.get(`${entidade}|${entidade_id}`) : null) ??
    comoTexto(d.email);
  const chave = texto("chave", d.chave);
  const partes = [
    nome,
    chave && `conta ${chave}`,
    mudanca(d, app, nomes),
    texto("perfil", d.perfil),
    texto("valor", d.valor ?? depois.valor),
    texto("mes", d.mes),
    quantos(d.gravados, "registro", "registros"),
    quantos(d.linhas, "linha", "linhas"),
    quantos(d.sumiram, "apagado", "apagados"),
    quantos(d.novas ?? d.pendencias_novas, "pendência nova", "pendências novas"),
    quantos(d.resolvidas ?? d.pendencias_resolvidas, "pendência fechada", "pendências fechadas"),
    texto("app", d.app ?? d.unidade),
    texto("erro", d.erro),
    comoTexto(d.justificativa),
  ].filter(Boolean);
  const frase = partes.join(" · ");
  return frase === "" ? "" : frase[0].toUpperCase() + frase.slice(1);
}

/** Os detalhes para o painel lateral, um por linha; o que a pessoa não entenderia fica de fora. */
export function camposDoEvento(detalhes: unknown, nomes: NomesDaAuditoria): { rotulo: string; valor: string }[] {
  const raiz = comoObjeto(detalhes);
  const app = comoTexto(raiz.app);
  const campos = (d: Objeto, prefixo: string): { rotulo: string; valor: string }[] =>
    Object.entries(d).flatMap(([campo, valor]) => {
      const rotulo = CAMPOS[campo];
      if (!rotulo) return [];
      if (ehObjeto(valor)) return campos(valor, `${rotulo}: `);
      if ((valor === null || valor === "") && campo !== "antes" && campo !== "depois") return [];
      return [{ rotulo: `${prefixo}${prefixo ? rotulo.toLowerCase().replace("cpf", "CPF").replace("cnpj", "CNPJ") : rotulo}`, valor: textoDoValor(campo, valor, app, nomes) }];
    });
  // Criou agora: não havia "antes", então os dados novos aparecem sem o prefixo "Depois".
  if (ehObjeto(raiz.depois) && (raiz.antes === null || raiz.antes === undefined)) {
    const resto = Object.fromEntries(Object.entries(raiz).filter(([campo]) => campo !== "antes" && campo !== "depois"));
    return [...campos(resto, ""), ...campos(raiz.depois, "")];
  }
  return campos(raiz, "");
}

/** Quem fez: o nome quando o Auth ainda conhece a pessoa; sem usuário, foi o próprio Hub. */
export function quemFez(usuarioId: string | null, nomes: ReadonlyMap<string, string>): string {
  if (!usuarioId) return "Hub";
  return nomes.get(usuarioId) || "Usuário removido";
}

/** Sem usuário no log, mas feito por uma pessoa que ainda não tinha entrado. */
export const ACOES_DE_QUEM_NAO_ENTROU = ["login_falhou", "senha_redefinicao_pedida"];
