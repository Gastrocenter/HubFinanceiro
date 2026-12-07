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
import { formatarCnpj, validarPj } from "@/cadastros/cnpj";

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

/** CNPJ e razão social do médico PJ (issue 25), para o repasse ir ao Omie. Vazios apagam. Auditado no banco. */
export async function definirPjDoMedico(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const id = Number(formulario.get("profissional"));
  if (!Number.isInteger(id)) return falha("Profissional inválido.");
  const pj = validarPj({ cnpj: formulario.get("cnpj"), razaoSocial: formulario.get("razao_social") });
  if (!pj.ok) return falha(pj.erro);

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_pj_do_profissional", {
    p_profissional_id: id,
    p_cnpj: pj.cnpj,
    p_razao_social: pj.razaoSocial,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível salvar o PJ: ${error.message}`);
  if (mudou === false) return sucesso("O PJ já era esse.");
  refresh();
  return sucesso(pj.cnpj === null ? "PJ apagado: o repasse deste médico não pode ir ao Omie." : `PJ salvo: ${formatarCnpj(pj.cnpj)}.`);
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
 * A conta corrente padrão de uma unidade no Omie (issue 26): o Omie recusa a conta a pagar sem ela. O financeiro
 * troca a conta na baixa, se precisar. Auditado no banco.
 */
export async function definirContaCorrenteDaUnidade(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const unidade = formulario.get("unidade");
  const codigo = String(formulario.get("codigo") ?? "");
  if (unidade !== "stella" && unidade !== "sabin") return falha("Unidade inválida.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_conta_corrente_da_unidade", {
    p_unidade: unidade,
    p_codigo: codigo === "" ? null : codigo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível trocar a conta corrente: ${error.message}`);
  if (mudou === false) return sucesso("A conta corrente já era essa.");
  refresh();
  return sucesso(`Conta corrente de ${ROTULO_DA_ABA[unidade]} salva.`);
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
