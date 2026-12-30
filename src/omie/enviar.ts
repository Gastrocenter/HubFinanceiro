/**
 * O envio ao Omie (issue 26): relê a fila no servidor, cria os cadastros que faltam, faz o Upsert de cada título e
 * grava o resultado. O que a tela mandou é só a escolha; o que vai é o que o banco diz agora. O banco e o Omie entram
 * por dependências, para o teste trocar os dois.
 */
import type { ClienteOmie } from "@/conectores/omie/cliente";
import {
  CHAMADA_DO_TITULO,
  codigoDoCliente,
  codigoDoTitulo,
  motivoParaNaoEnviar,
  pedidoDoCliente,
  pedidoDoTitulo,
  type TituloDaFila,
} from "./envio";
import { pagamentoDoTitulo, semDadosBancarios, type Favorecido } from "./favorecido";

/** Um lote cabe numa função do Vercel: o cliente do Omie faz no máximo 120 chamadas por minuto por app. */
export const MAXIMO_POR_ENVIO = 100;

export type RepositorioDoEnvio = {
  lerFila: (chaves: readonly string[]) => Promise<TituloDaFila[]>;
  /** O Pix ou a conta aprovados, ou null se o título vai sem eles. Falha se mudaram depois da aprovação. */
  lerFavorecido: (t: TituloDaFila) => Promise<Favorecido | null>;
  registrarEnvio: (r: {
    titulo: TituloDaFila;
    payload: Record<string, unknown> | null;
    codigoOmie: string | null;
    erro: string | null;
    resposta: unknown;
  }) => Promise<void>;
  registrarCadastroCriado: (r: { app: string; integracao: string; codigoOmie: string; nome: string }) => Promise<void>;
};

export type ResultadoDoEnvio = {
  enviados: string[];
  erros: { chave: string; erro: string }[];
  /** Escolhidos que não foram: saíram da fila, bloqueados ou com a chave desligada. Nada foi gravado para eles. */
  ignorados: { chave: string; motivo: string }[];
};

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : String(erro));

export async function enviarAoOmie({
  chaves,
  repositorio,
  clienteDoApp,
}: {
  chaves: readonly string[];
  repositorio: RepositorioDoEnvio;
  clienteDoApp: (app: string) => ClienteOmie;
}): Promise<ResultadoDoEnvio> {
  const pedidas = [...new Set(chaves)];
  if (pedidas.length > MAXIMO_POR_ENVIO) throw new Error(`Envie no máximo ${MAXIMO_POR_ENVIO} títulos de cada vez.`);
  const resultado: ResultadoDoEnvio = { enviados: [], erros: [], ignorados: [] };

  const fila = await repositorio.lerFila(pedidas);
  const naFila = new Map(fila.map((t) => [t.chave, t]));
  const prontos: TituloDaFila[] = [];
  for (const chave of pedidas) {
    const t = naFila.get(chave);
    const motivo = t ? motivoParaNaoEnviar(t) : "Não está mais na fila.";
    if (t && motivo === null) prontos.push(t);
    else resultado.ignorados.push({ chave, motivo: motivo ?? "Não está mais na fila." });
  }

  const falhar = async (t: TituloDaFila, erro: string, payload: Record<string, unknown> | null = null, resposta: unknown = null) => {
    await repositorio.registrarEnvio({ titulo: t, payload: semDadosBancarios(payload), codigoOmie: null, erro, resposta });
    resultado.erros.push({ chave: t.chave, erro });
  };

  for (const app of [...new Set(prontos.map((t) => t.app))].sort()) {
    const doApp = prontos.filter((t) => t.app === app);
    let omie: ClienteOmie;
    try {
      omie = clienteDoApp(app);
    } catch (erro) {
      for (const t of doApp) await falhar(t, mensagem(erro));
      continue;
    }

    // Cada cadastro que falta nasce uma vez; se falhar, os títulos dele ficam com o erro e continuam na fila.
    const cadastroComErro = new Map<string, string>();
    const tentados = new Set<string>();
    for (const t of doApp) {
      const integracao = t.cliente_integracao;
      if (!t.cliente_a_criar || !integracao || tentados.has(integracao)) continue;
      tentados.add(integracao);
      try {
        const resposta = await omie.chamar("geral/clientes", "UpsertCliente", pedidoDoCliente(t));
        const codigo = codigoDoCliente(resposta);
        if (!codigo) throw new Error("o Omie não devolveu o código do cadastro");
        await repositorio.registrarCadastroCriado({ app, integracao, codigoOmie: codigo, nome: t.cliente_nome ?? integracao });
      } catch (erro) {
        cadastroComErro.set(integracao, `Não foi possível criar "${t.cliente_nome}" no Omie: ${mensagem(erro)}`);
      }
    }

    for (const t of doApp) {
      const erroDoCadastro = t.cliente_integracao ? cadastroComErro.get(t.cliente_integracao) : undefined;
      if (erroDoCadastro) {
        await falhar(t, erroDoCadastro);
        continue;
      }
      let payload: Record<string, unknown>;
      try {
        payload = pedidoDoTitulo(t);
        const favorecido = t.natureza === "pagar" && t.tipo !== "taxa_de_cartao" ? await repositorio.lerFavorecido(t) : null;
        if (favorecido) payload = { ...payload, cnab_integracao_bancaria: pagamentoDoTitulo(favorecido) };
      } catch (erro) {
        await falhar(t, mensagem(erro));
        continue;
      }
      const { servico, upsert } = CHAMADA_DO_TITULO[t.natureza];
      let resposta: unknown;
      try {
        resposta = await omie.chamar(servico, upsert, payload);
      } catch (erro) {
        await falhar(t, mensagem(erro), payload);
        continue;
      }
      const codigo = codigoDoTitulo(resposta);
      if (!codigo) {
        await falhar(t, "O Omie respondeu sem o código do título.", payload, resposta);
        continue;
      }
      await repositorio.registrarEnvio({ titulo: t, payload: semDadosBancarios(payload), codigoOmie: codigo, erro: null, resposta });
      resultado.enviados.push(t.chave);
    }
  }
  return resultado;
}

/** "3 títulos enviados ao Omie. 1 com erro: …". */
export function textoDoResultado(r: ResultadoDoEnvio): string {
  const partes: string[] = [];
  partes.push(r.enviados.length === 1 ? "1 título enviado ao Omie." : `${r.enviados.length} títulos enviados ao Omie.`);
  if (r.erros.length > 0) {
    partes.push(`${r.erros.length} com erro, continuam na fila: ${r.erros[0].erro}${r.erros.length > 1 ? " (e outros)" : ""}`);
  }
  if (r.ignorados.length > 0) partes.push(`${r.ignorados.length} não foram: ${r.ignorados[0].motivo}`);
  return partes.join(" ");
}

/**
 * Cancela no Omie um título enviado (a pagar é excluída, a receber é cancelada). Só quando ele mudou ou saiu do
 * ProDoctor e ainda não tem baixa: com baixa vira pendência e o Hub não mexe.
 */
export function pedidoDeCancelamento(t: Pick<TituloDaFila, "natureza" | "codigo_omie" | "chave">) {
  if (!t.codigo_omie) throw new Error(`O título ${t.chave} não tem código no Omie.`);
  return t.natureza === "pagar"
    ? { servico: "financas/contapagar", call: "ExcluirContaPagar", param: { codigo_lancamento_omie: Number(t.codigo_omie) } }
    : { servico: "financas/contareceber", call: "CancelarContaReceber", param: { chave_lancamento: Number(t.codigo_omie) } };
}
