import { SERVICOS, type TipoOmie } from "./servicos";

/**
 * O aviso do Omie: `{ messageId, topic, event, author, appKey, appHash, origin }`. Ele só diz que algo mudou
 * (ADR-0006); o Hub busca o registro em seguida, pela API, com a credencial do app.
 */
export type AcaoDoWebhook =
  | { tipo: TipoOmie; modo: "consultar"; codigo: string }
  | { tipo: TipoOmie; modo: "listar" };

export type AvisoInterpretado = {
  app: string | null;
  topico: string | null;
  mensagemId: string | null;
  acao: AcaoDoWebhook | null;
  /**
   * Código do título cujos movimentos o Hub relê (issue 28): a baixa (data e valor pago) só vem de `financas/mf`.
   * Vale para todo aviso de título com código, porque incluir, alterar, excluir e cancelar a baixa mudam o que foi pago.
   */
  movimentosDoTitulo: string | null;
};

/** Do nome do tópico ("Financas.ContaPagar.BaixaRealizada") ao tipo do Hub. A ordem importa: "ContaCorrente" antes de "Conta". */
const TOPICOS: [RegExp, TipoOmie][] = [
  [/contapagar/i, "conta_pagar"],
  [/contareceber/i, "conta_receber"],
  [/contacorrente/i, "conta_corrente"],
  [/categoria/i, "categoria"],
  [/departamento/i, "departamento"],
  [/cliente/i, "cliente"],
];

const texto = (x: unknown) => (typeof x === "string" ? x.trim() || null : typeof x === "number" ? String(x) : null);

/** Procura um campo em qualquer profundidade (a baixa traz o título dentro de uma lista). */
export function encontrarCampo(valor: unknown, campo: string): string | null {
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const achado = encontrarCampo(item, campo);
      if (achado) return achado;
    }
    return null;
  }
  if (valor === null || typeof valor !== "object") return null;
  const objeto = valor as Record<string, unknown>;
  const direto = texto(objeto[campo]);
  if (direto) return direto;
  for (const filho of Object.values(objeto)) {
    const achado = encontrarCampo(filho, campo);
    if (achado) return achado;
  }
  return null;
}

/**
 * Decide o que buscar. Com o código do registro no evento, consulta só ele; sem o código, relista o tipo (os
 * que aceitam filtro, só o que mudou hoje). Tópico desconhecido, ou o aviso de teste do cadastro do webhook, não pede
 * nada. App que o Hub não conhece também não.
 */
export function interpretarAviso(payload: unknown, chavesDosApps: Readonly<Record<string, string>>): AvisoInterpretado {
  const p = (payload ?? {}) as Record<string, unknown>;
  const chave = texto(p.appKey);
  const app = Object.entries(chavesDosApps).find(([, k]) => chave !== null && k === chave)?.[0] ?? null;
  const topico = texto(p.topic);
  const mensagemId = texto(p.messageId);
  const tipo = topico ? TOPICOS.find(([padrao]) => padrao.test(topico.replaceAll(/[^a-z]/gi, "")))?.[1] : undefined;
  if (!app || !tipo) return { app, topico, mensagemId, acao: null, movimentosDoTitulo: null };

  const consulta = SERVICOS[tipo].consultar;
  const codigo = consulta ? encontrarCampo(p.event, consulta.campo) : null;
  const ehTitulo = tipo === "conta_pagar" || tipo === "conta_receber";
  return {
    app,
    topico,
    mensagemId,
    acao: codigo ? { tipo, modo: "consultar", codigo } : { tipo, modo: "listar" },
    movimentosDoTitulo: ehTitulo ? codigo : null,
  };
}
