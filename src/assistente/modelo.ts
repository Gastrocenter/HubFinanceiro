import "server-only";

/**
 * O modelo do assistente (issue 43, ADR-0007): um modelo de pesos abertos pelo AI Gateway da Vercel.
 *
 * O modelo é só um texto `criador/modelo`; trocar é mudar `ASSISTENTE_MODELO`, sem pacote novo. Na Vercel o Gateway
 * autentica pelo OIDC do projeto; fora dela (desenvolvimento), pela `AI_GATEWAY_API_KEY`. Nenhuma das duas vai ao
 * navegador.
 */
export const MODELO_PADRAO = "deepseek/deepseek-v4.1-flash";

/** Se o principal falhar ou estiver fora, o Gateway tenta estes, em ordem (também abertos). */
export const MODELOS_RESERVA = ["alibaba/qwen4-35b-a3b"];

export function modeloDoAssistente(): string {
  return process.env.ASSISTENTE_MODELO?.trim() || MODELO_PADRAO;
}

/** Na Vercel o OIDC vem do ambiente; fora dela, só com a chave do Gateway. */
export function assistenteConfigurado(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL);
}

/**
 * Regras de roteamento do Gateway (ADR-0007, LGPD): só provedores que não treinam com o que mandamos. Os reservas
 * entram só se o principal falhar.
 */
export const OPCOES_DO_GATEWAY: { disallowPromptTraining: boolean; models: string[] } = {
  disallowPromptTraining: true,
  models: MODELOS_RESERVA,
};
