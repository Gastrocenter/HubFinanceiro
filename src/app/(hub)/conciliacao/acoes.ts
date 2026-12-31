"use server";

import { refresh } from "next/cache";
import { ArquivoInvalido, contaConfere, decodificar, lerArquivoDoExtrato, separarNovos } from "@/conciliacao/ler-arquivo";
import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerContasCorrentes, lerLinhasParaComparar } from "./dados";
import { TAMANHO_MAXIMO, type PreviaDoArquivo } from "./previa";

/**
 * As ações da conciliação (issue 56). O banco confere tudo de novo e audita na mesma transação: mesmo valor e sentido,
 * linha pendente, conta sem outra linha. Por enquanto só no Hub: marcar no Omie entra depois de testar com um caso real.
 */

const id = (f: FormData, campo: string) => {
  const n = Number(f.get(campo));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export async function conciliarLinha(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  const conta = id(formulario, "conta");
  if (!linha || !conta) return falha("Linha ou conta inválida.");
  const { error } = await criarClienteAdmin().rpc("conciliar_linha", { p_linha_id: linha, p_conta_id: conta, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Linha conciliada.");
}

export async function aceitarSugestoes(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  let pares: { linha: number; conta: number }[];
  try {
    const lidos = JSON.parse(String(formulario.get("pares") ?? "[]")) as unknown;
    if (!Array.isArray(lidos)) throw new Error();
    pares = lidos.map((p) => ({ linha: Number((p as { linha: unknown }).linha), conta: Number((p as { conta: unknown }).conta) }));
    if (pares.some((p) => !Number.isSafeInteger(p.linha) || !Number.isSafeInteger(p.conta))) throw new Error();
  } catch {
    return falha("Sugestões inválidas. Atualize a tela.");
  }
  if (pares.length === 0) return falha("Nenhuma sugestão para aceitar.");
  const { data, error } = await criarClienteAdmin().rpc("conciliar_linhas", { p_pares: pares, p_usuario: sessao.usuarioId });
  if (error) return falha(`Nenhuma foi conciliada: ${error.message}`);
  refresh();
  const n = Number(data ?? pares.length);
  return sucesso(n === 1 ? "1 linha conciliada." : `${n} linhas conciliadas.`);
}

export async function ignorarLinha(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  const motivo = String(formulario.get("motivo") ?? "").trim();
  if (!linha) return falha("Linha inválida.");
  if (motivo === "") return falha("Escreva o motivo antes de ignorar.");
  const { error } = await criarClienteAdmin().rpc("ignorar_linha", { p_linha_id: linha, p_motivo: motivo, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Linha ignorada e registrada na auditoria.");
}

export async function desfazerConciliacao(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const linha = id(formulario, "linha");
  if (!linha) return falha("Linha inválida.");
  const { error } = await criarClienteAdmin().rpc("desfazer_conciliacao", { p_linha_id: linha, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  return sucesso("Desfeito. A linha voltou para Pendentes.");
}

/** Lê o arquivo e separa o que falta no Hub. A prévia e a importação passam por aqui, então a tela mostra o que vai entrar. */
async function lerEnviado(formulario: FormData) {
  const arquivo = formulario.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) throw new ArquivoInvalido("Escolha um arquivo OFX ou CSV.");
  if (arquivo.size > TAMANHO_MAXIMO) throw new ArquivoInvalido("O arquivo é grande demais. Baixe um período menor no banco.");
  const db = criarClienteAdmin();
  const chave = String(formulario.get("conta") ?? "");
  const conta = (await lerContasCorrentes(db)).find((c) => c.chave === chave);
  if (!conta) throw new ArquivoInvalido("Conta corrente não encontrada. Atualize a tela.");
  if (conta.omieCash) throw new ArquivoInvalido("O extrato da Omie.CASH vem direto do Omie e não é importado por arquivo.");
  const extrato = lerArquivoDoExtrato(decodificar(new Uint8Array(await arquivo.arrayBuffer())), hojeEmSaoPaulo());
  const novos = separarNovos(extrato.movimentos, await lerLinhasParaComparar(db, conta.app, conta.codigo, extrato.de, extrato.ate));
  return { db, conta, extrato, novos };
}

/** O que o arquivo traz, antes de gravar. Não grava nada. */
export async function preverExtrato(formulario: FormData): Promise<{ ok: true; previa: PreviaDoArquivo } | { ok: false; erro: string }> {
  await exigirAcesso("conciliar");
  try {
    const { conta, extrato, novos } = await lerEnviado(formulario);
    const entradas = novos.filter((m) => !m.valor.startsWith("-"));
    const saidas = novos.filter((m) => m.valor.startsWith("-"));
    return {
      ok: true,
      previa: {
        periodo: `${formatarData(extrato.de)} a ${formatarData(extrato.ate)}`,
        novos: novos.length,
        repetidos: extrato.movimentos.length - novos.length,
        futuros: extrato.futuros,
        entradas: { quantos: entradas.length, total: formatarReais(somarValores(entradas.map((m) => m.valor))) },
        saidas: { quantos: saidas.length, total: formatarReais(somarValores(saidas.map((m) => m.valor)).replace("-", "")) },
        outraConta: contaConfere(extrato.contaDoArquivo, conta.numero) === false,
        semSaidas: extrato.movimentos.every((m) => !m.valor.startsWith("-")),
      },
    };
  } catch (e) {
    if (e instanceof ArquivoInvalido) return { ok: false, erro: e.message };
    throw e;
  }
}

export async function importarExtrato(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  try {
    const { db, conta, extrato, novos } = await lerEnviado(formulario);
    if (novos.length === 0) return falha("Todos os movimentos deste arquivo já estão no Hub.");
    const { error } = await db.rpc("importar_extrato", {
      p_app: conta.app,
      p_conta_corrente: conta.codigo,
      p_formato: extrato.formato,
      p_de: extrato.de,
      p_ate: extrato.ate,
      p_saldo: extrato.saldo,
      p_movimentos: novos,
      p_usuario: sessao.usuarioId,
    });
    if (error) return falha(error.message);
    refresh();
    return sucesso(`${novos.length === 1 ? "1 movimento importado" : `${novos.length} movimentos importados`}, de ${formatarData(extrato.de)} a ${formatarData(extrato.ate)}.`);
  } catch (e) {
    if (e instanceof ArquivoInvalido) return falha(e.message);
    throw e;
  }
}

export async function desfazerImportacao(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("conciliar");
  const leitura = id(formulario, "leitura");
  if (!leitura) return falha("Importação inválida. Atualize a tela.");
  const { data, error } = await criarClienteAdmin().rpc("desfazer_importacao", { p_leitura_id: leitura, p_usuario: sessao.usuarioId });
  if (error) return falha(error.message);
  refresh();
  const n = Number(data);
  return sucesso(n === 1 ? "Importação desfeita: 1 linha saiu do extrato." : `Importação desfeita: ${n} linhas saíram do extrato.`);
}
