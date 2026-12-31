/**
 * Trava de página desatualizada (issue 57). A Vercel atende o clique de uma página aberta com a versão em que ela foi
 * aberta, por horas depois de um deploy: em 30/12/2026 dois envios saíram assim, pela versão que ainda não mandava o Pix.
 * Antes de aprovar ou enviar, quem atende o clique pergunta ao endereço de produção qual versão está no ar.
 */
export const HUB_ATUALIZADO = "O Hub foi atualizado. Recarregue a página e tente de novo. Nada foi gravado nem enviado.";
export const VERSAO_NAO_CONFERIDA =
  "Não foi possível conferir se esta página está atualizada. Recarregue e tente de novo. Nada foi gravado nem enviado.";

type Ambiente = Partial<Record<"VERCEL_ENV" | "VERCEL_DEPLOYMENT_ID" | "VERCEL_PROJECT_PRODUCTION_URL", string>>;

/**
 * O motivo para recusar, ou `null` se a versão é a que está no ar. Sem resposta, recusa: é pagamento, e tentar de novo
 * custa pouco. Fora da produção não há versão a comparar.
 */
export async function motivoDaVersao(
  ambiente: Ambiente = process.env as Ambiente,
  buscar: (url: string, opcoes: RequestInit) => Promise<Response> = fetch,
): Promise<string | null> {
  if (ambiente.VERCEL_ENV !== "production") return null;
  const { VERCEL_DEPLOYMENT_ID: minha, VERCEL_PROJECT_PRODUCTION_URL: endereco } = ambiente;
  try {
    if (!minha || !endereco) throw new Error("variáveis da Vercel ausentes");
    const resposta = await buscar(`https://${endereco}/api/versao`, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const { versao } = (await resposta.json()) as { versao?: unknown };
    if (typeof versao !== "string" || versao === "") throw new Error("resposta sem versão");
    return versao === minha ? null : HUB_ATUALIZADO;
  } catch (erro) {
    console.error(`conferir a versão do Hub: ${erro instanceof Error ? erro.message : String(erro)}`);
    return VERSAO_NAO_CONFERIDA;
  }
}
