import { tokenConfere } from "@/conectores/omie/token-do-webhook";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { registrarAviso } from "@/sync/fila-omie";

/**
 * Webhook do Omie (issue 24): um endereço só para todos os apps; o app sai do `appKey` do aviso.
 * Responde 2xx logo depois de guardar o aviso e enfileirar a leitura: o Omie espera no máximo 7 s e segura os
 * avisos seguintes do mesmo app enquanto este não for aceito. A leitura em si roda na fila (processar-omie).
 */
export async function POST(pedido: Request) {
  if (!tokenConfere(new URL(pedido.url).searchParams.get("token"), process.env.OMIE_WEBHOOK_TOKEN)) {
    return new Response("Token inválido.", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = await pedido.json();
  } catch {
    return new Response("Corpo sem JSON.", { status: 400 });
  }
  const resultado = await registrarAviso(criarClienteAdmin(), payload);
  console.log(JSON.stringify({ webhook: "omie", ...resultado }));
  return Response.json({ recebido: true });
}
