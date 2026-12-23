/**
 * Regras de texto da conversa com o assistente (issue 43). A resposta é markdown renderizado pelo Streamdown sem HTML;
 * aqui fica o que é regra do Hub: link só é clicável quando aponta para dentro do Hub (`/…`). Link externo vira
 * texto — o modelo não decide para onde a pessoa navega, e `javascript:` nunca vira href.
 */
export function ehLinkInterno(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//") && !href.includes("\\");
}

export const ERRO_GENERICO_DO_ASSISTENTE = "Algo deu errado ao responder. Tente de novo.";

/**
 * O texto do alerta quando a rota recusa a pergunta. O chat entrega o corpo da resposta como mensagem do erro; se for
 * o JSON da rota (`{ erro: "…" }`), a pessoa vê o motivo (limite por hora, assistente não configurado). Qualquer
 * outra coisa, inclusive erro do provedor, vira a frase genérica.
 */
export function mensagemDeErroDoAssistente(mensagem: string | undefined): string {
  if (!mensagem) return ERRO_GENERICO_DO_ASSISTENTE;
  try {
    const corpo: unknown = JSON.parse(mensagem);
    if (corpo && typeof corpo === "object" && "erro" in corpo) {
      const erro = (corpo as { erro: unknown }).erro;
      if (typeof erro === "string" && erro.trim() !== "" && erro.length <= 200) return erro.trim();
    }
  } catch {
    // não é JSON: cai na frase genérica
  }
  return ERRO_GENERICO_DO_ASSISTENTE;
}
