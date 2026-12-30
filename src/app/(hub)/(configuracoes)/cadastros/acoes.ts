"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { carregarSugestoes } from "@/cadastros/sinais";
import { sugestoesAplicaveis } from "@/cadastros/sugestoes-aplicaveis";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { lerUnidadePedida } from "@/cadastros/unidade-do-convenio";
import { formatarDocumento, validarRecebedor } from "@/cadastros/documento";

/** Revisa um cadastro do de-para. Para profissional, `medico` diz se é médico (D-J). */
export async function revisarCadastro(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const id = Number(formulario.get("id"));
  const medico = formulario.get("medico");
  if (!Number.isInteger(id)) return falha("Cadastro inválido.");

  const { error } = await criarClienteAdmin().rpc("revisar_cadastro", {
    p_de_para_id: id,
    p_usuario: sessao.usuarioId,
    p_eh_medico: medico === "sim" ? true : medico === "nao" ? false : null,
  });
  if (error) return falha(`Não foi possível revisar: ${error.message}`);
  refresh();
  return sucesso(medico === "sim" ? "Marcado como médico." : medico === "nao" ? "Marcado como não médico." : "Cadastro confirmado.");
}

/** Corrige a unidade de um convênio (issue 13). Só admin e financeiro (`revisar_cadastros`); auditado no banco. */
export async function definirUnidadeDoConvenio(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const id = Number(formulario.get("id"));
  const unidade = lerUnidadePedida(formulario.get("unidade"));
  if (!Number.isInteger(id)) return falha("Convênio inválido.");
  if (unidade === undefined) return falha("Unidade inválida.");

  const { error } = await criarClienteAdmin().rpc("definir_unidade_do_convenio", {
    p_de_para_id: id,
    p_unidade: unidade,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível mudar a unidade: ${error.message}`);
  refresh();
  return sucesso(unidade === null ? "Convênio sem unidade: aparece só na aba Todas." : `Convênio ligado a ${ROTULO_DA_ABA[unidade]}.`);
}

/**
 * Marca "Não se aplica" em um ou vários convênios sem unidade (issue 59): param de avisar e continuam só em Todas. O
 * banco pula o que já tem unidade, porque tirá-la mudaria a aba do dinheiro. Auditado no banco, um por convênio.
 */
export async function marcarSemUnidadeDeProposito(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const ids = formulario.getAll("id").map(Number);
  if (ids.length === 0 || ids.length > 1000 || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) return falha("Convênios inválidos.");

  const { data, error } = await criarClienteAdmin().rpc("marcar_convenios_sem_unidade", { p_de_para_ids: ids, p_usuario: sessao.usuarioId });
  if (error) return falha(`Não foi possível marcar: ${error.message}`);
  refresh();
  const quantos = Number(data);
  if (quantos === 0) return falha("Nada foi marcado: esses convênios já têm unidade ou já estavam marcados.");
  return sucesso(quantos === 1 ? "Convênio marcado: não avisa mais que falta a unidade." : `${quantos} convênios marcados: não avisam mais que falta a unidade.`);
}

/**
 * Aceita, de uma vez, as sugestões de médico / não médico que estavam na tela. Recalcula as sugestões no servidor
 * e aplica só as exibidas que não mudaram desde então (code-review item 6). Exige a confirmação marcada e audita
 * cada marcação (D-J).
 */
export async function aceitarSugestoes(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  if (formulario.get("confirmo") !== "sim") return falha("Marque a confirmação antes de aceitar as sugestões.");

  const db = criarClienteAdmin();
  const sugestoes = await carregarSugestoes(db);
  const aRevisar = await lerTudo(
    (de, ate) => db.from("de_para").select("id").eq("tipo", "profissional").is("revisado_em", null).order("id").range(de, ate),
    "ler profissionais a revisar",
  );
  const atuais = new Map(aRevisar.map(({ id }) => [id as number, sugestoes.get(id)?.sugestao ?? null]));
  const exibidas = formulario.getAll("exibida").map(String);

  const aplicaveis = sugestoesAplicaveis(exibidas, atuais);
  let aplicadas = 0;
  for (const { id, ehMedico } of aplicaveis) {
    const { error: e } = await db.rpc("revisar_cadastro", { p_de_para_id: id, p_usuario: sessao.usuarioId, p_eh_medico: ehMedico });
    if (e) {
      // As anteriores já ficaram gravadas (cada revisão é atômica e auditada): a mensagem diz quantas.
      refresh();
      return falha(`${aplicadas} sugestões aplicadas; o cadastro ${id} falhou: ${e.message}`);
    }
    aplicadas++;
  }
  refresh();
  const deFora = exibidas.length - aplicadas;
  return sucesso(
    deFora > 0
      ? `${aplicadas} sugestões aplicadas. ${deFora} mudaram desde que a tela abriu e ficaram de fora.`
      : `${aplicadas} sugestões aplicadas.`,
  );
}

/** O CNPJ ou CPF de quem recebe o repasse do médico (issues 25 e 47), para o repasse ir ao Omie. Vazios apagam. Auditado no banco. */
export async function definirRecebedorDoMedico(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const id = Number(formulario.get("profissional"));
  if (!Number.isInteger(id)) return falha("Profissional inválido.");
  const recebedor = validarRecebedor({ documento: formulario.get("documento"), nome: formulario.get("nome") });
  if (!recebedor.ok) return falha(recebedor.erro);

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_pj_do_profissional", {
    p_profissional_id: id,
    // O parâmetro ficou com o nome antigo: aceita os dois documentos.
    p_cnpj: recebedor.documento,
    p_razao_social: recebedor.nome,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível salvar o CNPJ ou CPF: ${error.message}`);
  if (mudou === false) return sucesso("O cadastro já era esse.");
  refresh();
  return sucesso(
    recebedor.documento === null
      ? "CNPJ ou CPF apagado: o repasse deste médico não pode ir ao Omie."
      : `Salvo: ${formatarDocumento(recebedor.documento)}.`,
  );
}

/** O departamento do Omie de uma unidade (issue 25). Auditado no banco; depois confere as pendências. */
export async function definirDepartamentoDaUnidade(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const unidade = formulario.get("unidade");
  const codigo = String(formulario.get("codigo") ?? "");
  if (unidade !== "stella" && unidade !== "sabin") return falha("Unidade inválida.");

  const db = criarClienteAdmin();
  const { data: mudou, error } = await db.rpc("definir_departamento_da_unidade", {
    p_unidade: unidade,
    p_codigo: codigo === "" ? null : codigo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível trocar o departamento: ${error.message}`);
  if (mudou === false) return sucesso("O departamento já era esse.");
  await db.rpc("conferir_de_para_do_omie");
  refresh();
  return sucesso(`Departamento de ${ROTULO_DA_ABA[unidade]} salvo.`);
}

/**
 * A conta corrente de pagamento ou de recebimento de uma unidade no Omie (issues 26 e 57): sem ela, a conta não vai. O financeiro
 * troca a conta na baixa, se precisar. Auditado no banco.
 */
export async function definirContaCorrenteDaUnidade(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const unidade = formulario.get("unidade");
  const codigo = String(formulario.get("codigo") ?? "");
  const natureza = formulario.get("natureza");
  if (unidade !== "stella" && unidade !== "sabin") return falha("Unidade inválida.");
  if (natureza !== "pagar" && natureza !== "receber") return falha("Pedido inválido.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_conta_corrente_da_unidade", {
    p_unidade: unidade,
    p_natureza: natureza,
    p_codigo: codigo === "" ? null : codigo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível trocar a conta corrente: ${error.message}`);
  if (mudou === false) return sucesso("A conta corrente já era essa.");
  refresh();
  return sucesso(`Conta de ${natureza === "pagar" ? "pagamento" : "recebimento"} de ${ROTULO_DA_ABA[unidade]} salva.`);
}

/**
 * Liga um fornecedor, prestador ou convênio das contas a um cadastro que já existe no Omie (issue 25), num app.
 * `codigo` vazio desliga: o envio (issue 26) cria o cadastro. Auditado no banco.
 */
export async function ligarCadastroDoOmie(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const app = String(formulario.get("app") ?? "");
  const tipo = String(formulario.get("tipo") ?? "");
  const nome = String(formulario.get("nome") ?? "");
  const codigo = String(formulario.get("codigo") ?? "");
  if (app === "" || tipo === "" || nome === "") return falha("Cadastro inválido.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_cadastro_omie", {
    p_app: app,
    p_tipo: tipo,
    p_nome: nome,
    p_codigo: codigo === "" ? null : codigo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível ligar ao Omie: ${error.message}`);
  if (mudou === false) return sucesso("A ligação já era essa.");
  refresh();
  return sucesso(codigo === "" ? `"${nome}" será criado no Omie no envio.` : `"${nome}" ligado ao cadastro do Omie.`);
}
