import { connection } from "next/server";

/**
 * A versão do Hub que está no ar, para a trava de página desatualizada (`src/lib/versao-do-hub.ts`). Sem sessão: quem
 * pergunta é o servidor de uma versão anterior. Só devolve o código do deploy, que já aparece nos arquivos da página.
 */
export async function GET() {
  // Sem isto a resposta seria gerada na compilação e ficaria guardada.
  await connection();
  return Response.json({ versao: process.env.VERCEL_DEPLOYMENT_ID ?? null }, { headers: { "Cache-Control": "no-store" } });
}
