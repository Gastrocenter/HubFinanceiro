"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteOmie } from "@/conectores/omie/cliente";
import { motivoParaNaoEnviar, resumoDoEnvio, type ResumoDoEnvio } from "@/omie/envio";
import { enviarAoOmie, MAXIMO_POR_ENVIO, pedidoDeCancelamento, textoDoResultado } from "@/omie/enviar";
import { lerFilaDasContas, lerFilaDoOmie, repositorioDoEnvio } from "@/omie/repositorio-do-envio";

export type Preparo =
  | { ok: true; chaves: string[]; resumo: ResumoDoEnvio; ignorados: { chave: string; motivo: string }[] }
  | { ok: false; erro: string };

/**
 * Reenviar ou cancelar fecha a pendência "mudou no ProDoctor" (issue 51): confere de novo na hora, para a linha e a
 * Conferência não esperarem a próxima sincronização. Se falhar, a sincronização confere depois; o envio já está gravado.
 */
async function reconferir(db: ReturnType<typeof criarClienteAdmin>) {
  const { error } = await db.rpc("conferir_envios_do_omie");
  if (error) console.error(`conferir envios do Omie depois do envio: ${error.message}`);
}

const lerChaves = (formulario: FormData) => [...new Set(formulario.getAll("chave").map(String).filter((c) => c !== ""))];

/**
 * O que a confirmação mostra, lido do banco agora: das chaves escolhidas na fila ou das contas escolhidas na tela de
 * contas. Não grava nada.
 */
export async function prepararEnvioAoOmie(escolha: { chaves: string[]; contas?: never } | { contas: number[]; chaves?: never }): Promise<Preparo> {
  await exigirAcesso("enviar_omie");
  const db = criarClienteAdmin();
  const contas = (escolha.contas ?? []).filter((id) => Number.isInteger(id));
  // A tela de contas escolhe contas; a da fila, chaves. Cada caminho lê a fila uma vez.
  const dasContas = contas.length > 0 ? await lerFilaDasContas(db, contas) : null;
  const pedidas = [...new Set(dasContas ? dasContas.map((t) => t.chave) : (escolha.chaves ?? []))];
  if (pedidas.length === 0) return { ok: false, erro: "Nenhuma das escolhidas está na fila do Omie." };
  if (pedidas.length > MAXIMO_POR_ENVIO) return { ok: false, erro: `Escolha no máximo ${MAXIMO_POR_ENVIO} títulos de cada vez.` };

  const fila = dasContas ?? (await lerFilaDoOmie(db, pedidas));
  const porChave = new Map(fila.map((t) => [t.chave, t]));
  const prontos = fila.filter((t) => motivoParaNaoEnviar(t) === null);
  const ignorados = pedidas
    .filter((c) => !prontos.some((t) => t.chave === c))
    .map((chave) => {
      const t = porChave.get(chave);
      return { chave, motivo: t ? (motivoParaNaoEnviar(t) ?? "") : "Não está mais na fila." };
    });
  return { ok: true, chaves: prontos.map((t) => t.chave), resumo: resumoDoEnvio(prontos), ignorados };
}

/** Envia os títulos escolhidos. Clicar é a aprovação (ADR-0006); cada título fica auditado com o usuário. */
export async function enviarTitulosAoOmie(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("enviar_omie");
  const chaves = lerChaves(formulario);
  if (chaves.length === 0) return falha("Escolha ao menos um título.");
  if (chaves.length > MAXIMO_POR_ENVIO) return falha(`Envie no máximo ${MAXIMO_POR_ENVIO} títulos de cada vez.`);

  const db = criarClienteAdmin();
  const clientes = new Map<string, ReturnType<typeof criarClienteOmie>>();
  let resultado;
  try {
    resultado = await enviarAoOmie({
      chaves,
      repositorio: repositorioDoEnvio(db, sessao.usuarioId),
      clienteDoApp: (app) => {
        if (!clientes.has(app)) clientes.set(app, criarClienteOmie({ app }));
        return clientes.get(app)!;
      },
    });
  } catch (erro) {
    refresh();
    return falha(`O envio parou: ${erro instanceof Error ? erro.message : String(erro)}. O que já foi está gravado.`);
  }
  await reconferir(db);
  refresh();
  const texto = textoDoResultado(resultado);
  return resultado.enviados.length === 0 && (resultado.erros.length > 0 || resultado.ignorados.length > 0) ? falha(texto) : sucesso(texto);
}

/**
 * Cancela no Omie um título que mudou ou saiu do ProDoctor (a pagar é excluída, a receber é cancelada). O banco recusa
 * título que não está enviado; com baixa no Omie o título nem chega à fila.
 */
export async function cancelarTituloNoOmie(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("enviar_omie");
  const chave = String(formulario.get("chave") ?? "");
  if (chave === "") return falha("Título inválido.");

  const db = criarClienteAdmin();
  const [titulo] = await lerFilaDoOmie(db, [chave]);
  if (!titulo || titulo.situacao !== "mudou") return falha("Só um título enviado que mudou no ProDoctor pode ser cancelado aqui.");
  if (!titulo.envio_ligado) return falha("O envio deste app está desligado.");

  let resposta: unknown;
  try {
    const pedido = pedidoDeCancelamento(titulo);
    resposta = await criarClienteOmie({ app: titulo.app }).chamar(pedido.servico, pedido.call, pedido.param);
  } catch (erro) {
    return falha(`O Omie não cancelou: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  const { error } = await db.rpc("registrar_cancelamento_omie", { p_chave: chave, p_resposta: resposta ?? null, p_usuario: sessao.usuarioId });
  if (error) return falha(`Cancelado no Omie, mas não foi possível gravar: ${error.message}`);
  await reconferir(db);
  refresh();
  return sucesso(titulo.natureza === "pagar" ? "Título excluído no Omie." : "Título cancelado no Omie.");
}

/** Liga ou desliga o envio de um app (ADR-0003). Só admin; auditado no banco. */
export async function definirEnvioLigado(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("preparar_omie");
  const app = String(formulario.get("app") ?? "");
  const ligado = formulario.get("ligado");
  if (app === "" || (ligado !== "sim" && ligado !== "nao")) return falha("Pedido inválido.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_envio_ligado", {
    p_app: app,
    p_ligado: ligado === "sim",
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível mudar o envio: ${error.message}`);
  if (mudou === false) return sucesso("Já estava assim.");
  refresh();
  return sucesso(ligado === "sim" ? "Envio ligado." : "Envio desligado: a fila continua visível, sem o botão de enviar.");
}

/**
 * Data de corte de um app (issue 28): sempre o dia 1 de um mês, para um mês não ficar dividido entre duas fontes. A
 * partir dela, o realizado das contas enviadas é a baixa do Omie. Só o admin muda, e vai para a auditoria.
 */
export async function definirDataDeCorte(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("preparar_omie");
  const app = String(formulario.get("app") ?? "");
  const tirar = formulario.get("tirar") === "sim";
  const mes = String(formulario.get("mes") ?? "");
  if (app === "") return falha("Pedido inválido.");
  if (!tirar && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return falha("Escolha o mês do corte.");

  const { data: mudou, error } = await criarClienteAdmin().rpc("definir_data_de_corte", {
    p_app: app,
    p_data: tirar ? null : `${mes}-01`,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível mudar a data de corte: ${error.message}`);
  if (mudou === false) return sucesso("Já estava assim.");
  refresh();
  return sucesso(
    tirar
      ? "Data de corte removida: o realizado volta a vir do ProDoctor."
      : `Data de corte em 01/${mes.slice(5)}/${mes.slice(0, 4)}: a partir dela, o realizado das contas enviadas é a baixa do Omie.`,
  );
}
