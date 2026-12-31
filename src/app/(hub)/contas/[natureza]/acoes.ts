"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { motivoDaVersao } from "@/lib/versao-do-hub";
import { montarDetalhe, type ContaLigada, type DetalheDoPopUp, type DetalheNoBanco } from "@/contas/detalhe";
import { lerContaDoHub, lerContaNova } from "@/contas/conta-do-hub";

/**
 * Aprovar e devolver contas a pagar no Hub (decidido com o usuário em 21/12/2026): a conta a pagar em aberto só vai ao
 * Omie depois de aprovada por quem tem `aprovar_despesa`. Enviar continua sendo outro passo, de quem tem `enviar_omie`.
 * O banco relê cada título, recusa se o valor não é o que a pessoa viu, guarda a origem aprovada e grava a auditoria.
 */

/** A chave do título de uma conta (`titulos_do_omie`): do ProDoctor, ou do Hub (PD-HUB-HUB-<número>, issue 52). */
const CHAVE_DE_CONTA = /^PD-[A-Z0-9_]+-(\d+|HUB)-\d+$/;
const VALOR = /^-?\d+(\.\d{1,2})?$/;
/** O mesmo limite do banco (`registrar_aprovacoes_omie`). */
const MAXIMO_POR_VEZ = 200;

function lerPedido(formulario: FormData): { chaves: string[]; valores: string[] } | null {
  const chaves = formulario.getAll("chave").map(String);
  const valores = formulario.getAll("valor").map(String);
  if (chaves.length === 0 || chaves.length !== valores.length || chaves.length > MAXIMO_POR_VEZ) return null;
  if (new Set(chaves).size !== chaves.length) return null;
  if (!chaves.every((c) => CHAVE_DE_CONTA.test(c)) || !valores.every((v) => VALOR.test(v))) return null;
  return { chaves, valores };
}

/** Aprova uma conta (botão da linha) ou várias (as marcadas na tabela). */
export async function aprovarContas(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("aprovar_despesa");
  const desatualizada = await motivoDaVersao();
  if (desatualizada) return falha(desatualizada);
  const pedido = lerPedido(formulario);
  if (!pedido) return falha("Pedido inválido.");

  const { data: gravadas, error } = await criarClienteAdmin().rpc("registrar_aprovacoes_omie", {
    p_chaves: pedido.chaves,
    p_valores: pedido.valores,
    p_decisao: "aprovado",
    p_motivo: null,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(error.message);
  refresh();
  const n = pedido.chaves.length;
  if (gravadas === 0) return sucesso(n === 1 ? "Já estava aprovada." : "Já estavam aprovadas.");
  return sucesso(n === 1 ? "Conta aprovada: já pode ir ao Omie." : `${gravadas} contas aprovadas: já podem ir ao Omie.`);
}

/** Devolve uma conta com o motivo: ela não vai ao Omie até ser aprovada. */
export async function devolverConta(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("aprovar_despesa");
  const desatualizada = await motivoDaVersao();
  if (desatualizada) return falha(desatualizada);
  const pedido = lerPedido(formulario);
  if (!pedido || pedido.chaves.length !== 1) return falha("Pedido inválido.");
  const motivo = String(formulario.get("motivo") ?? "").trim();
  if (!motivo) return falha("Escreva o motivo da devolução.");
  if (motivo.length > 500) return falha("O motivo passa de 500 caracteres.");

  const { data: gravadas, error } = await criarClienteAdmin().rpc("registrar_aprovacoes_omie", {
    p_chaves: pedido.chaves,
    p_valores: pedido.valores,
    p_decisao: "devolvido",
    p_motivo: motivo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(error.message);
  refresh();
  if (gravadas === 0) return sucesso("Já estava devolvida com esse motivo.");
  return sucesso("Conta devolvida, com o motivo na auditoria.");
}

/**
 * Conta a pagar lançada no Hub (issue 52, 22/12/2026): conta única ou parcelas. Quem tem `lancar_despesa` lança; o banco
 * confere o item do plano, divide as parcelas e grava a auditoria. A conta nasce esperando aprovação, e quem lançou não
 * aprova.
 */
const campoDe = (formulario: FormData) => (nome: string) => String(formulario.get(nome) ?? "");

export async function lancarConta(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("lancar_despesa");
  const lida = lerContaNova(campoDe(formulario));
  if (!lida.ok) return falha(lida.erro);
  const { data, error } = await criarClienteAdmin().rpc("lancar_conta_do_hub", { p_usuario: sessao.usuarioId, p_conta: lida.conta });
  if (error) return falha(error.message);
  refresh();
  const n = (data ?? []).length;
  return sucesso(n > 1 ? `${n} parcelas lançadas: esperam aprovação de outra pessoa.` : "Conta lançada: espera aprovação de outra pessoa.");
}

const lerId = (formulario: FormData) => {
  const id = String(formulario.get("id") ?? "");
  return /^\d{1,18}$/.test(id) ? id : null;
};

/** Editar uma conta (uma parcela) do Hub: só quem lançou, antes da aprovação e do Omie. */
export async function editarConta(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("lancar_despesa");
  const id = lerId(formulario);
  if (!id) return falha("Pedido inválido.");
  const lida = lerContaDoHub(campoDe(formulario));
  if (!lida.ok) return falha(lida.erro);
  const { error } = await criarClienteAdmin().rpc("editar_conta_do_hub", { p_usuario: sessao.usuarioId, p_id: Number(id), p_conta: lida.conta });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Conta alterada, com o antes e o depois na auditoria.");
}

/** Excluir uma conta do Hub que nunca foi ao Omie: exclusão de verdade, com o que ela era na auditoria. */
export async function excluirConta(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("lancar_despesa");
  const id = lerId(formulario);
  if (!id) return falha("Pedido inválido.");
  const { error } = await criarClienteAdmin().rpc("excluir_conta_do_hub", { p_usuario: sessao.usuarioId, p_id: Number(id) });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Conta excluída. O que ela era ficou na auditoria.");
}

/** O que o pop-up da conta mostra além da linha (issue 30). Só leitura; quem vê a lista vê o detalhe. */
export async function lerDetalheDaConta(id: string): Promise<{ detalhe: DetalheDoPopUp } | { erro: string }> {
  await exigirAcesso("ver_contas");
  if (typeof id !== "string" || !/^\d{1,15}$/.test(id)) return { erro: "Conta inválida." };
  const db = criarClienteAdmin();
  const { data, error } = await db
    .from("contas_pagar_receber")
    .select(
      "empresa, codigo_local, numero, conta_pagar_receber_pai, natureza_da_conta, historico, numero_documento, forma_efetivacao, conta, fatura, num_repasse, percentual_taxa:percentual_taxa::text, parcela, parcelas",
    )
    .eq("id", Number(id))
    .maybeSingle();
  if (error) return { erro: "O banco não respondeu. Tente de novo." };
  if (!data) return { erro: "Esta conta não existe mais. Recarregue a página." };
  const c = data as unknown as DetalheNoBanco & { empresa: string; codigo_local: string; numero: string; conta_pagar_receber_pai: string | null };

  // A taxa de cartão aponta para a venda; a venda é achada pelas taxas que apontam para ela.
  const pagar = c.natureza_da_conta === "pagar";
  const pai = c.conta_pagar_receber_pai?.trim();
  let ligadas: ContaLigada[] = [];
  if (!pagar || pai) {
    const busca = db
      .from("contas_pagar_receber")
      .select(pagar ? "numero, data_vencimento, valor:credito_valor::text" : "numero, data_vencimento, valor:debito_valor::text")
      .eq("empresa", c.empresa)
      .eq("codigo_local", c.codigo_local)
      .eq("natureza_da_conta", pagar ? "receber" : "pagar")
      .eq("visto_na_ultima_sync", true);
    const r = await (pagar ? busca.eq("numero", pai!) : busca.eq("conta_pagar_receber_pai", c.numero)).order("numero").limit(10);
    if (r.error) return { erro: "O banco não respondeu. Tente de novo." };
    ligadas = (r.data ?? []) as unknown as ContaLigada[];
  }
  return { detalhe: montarDetalhe(c, ligadas) };
}
