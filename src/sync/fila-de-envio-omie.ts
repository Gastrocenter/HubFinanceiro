import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteOmie, type ClienteOmie } from "@/conectores/omie/cliente";
import type { Origem } from "@/omie/envio";
import { processarFilaDeEnvio } from "@/omie/processar-fila";
import { repositorioDoEnvio } from "@/omie/repositorio-do-envio";

/** Cada lote leva até um minuto (120 chamadas por minuto por app, duas por título no pior caso). */
const TITULOS_POR_LOTE = 50;
const POSSE_SEGUNDOS = 360;

/** Põe na fila o que o automático deve mandar. Com o automático desligado em todos os apps, não faz nada. */
export async function enfileirarEnvioAutomatico(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.rpc("enfileirar_envio_automatico");
  if (error) throw new Error(`enfileirar o envio automático: ${error.message}`);
  return data as number;
}

/** Envia o que está na fila até o prazo. Duas rodadas ao mesmo tempo não pegam o mesmo título (posse no banco). */
export async function enviarFilaAoOmie(db: SupabaseClient, prazoFinal: number) {
  const clientes = new Map<string, ClienteOmie>();
  const resumo = await processarFilaDeEnvio({
    prazoFinal,
    repositorioDe: (pedidoPor) => repositorioDoEnvio(db, pedidoPor),
    clienteDoApp: (app) => {
      if (!clientes.has(app)) clientes.set(app, criarClienteOmie({ app }));
      return clientes.get(app)!;
    },
    fila: {
      reivindicar: async () => {
        const { data, error } = await db.rpc("reivindicar_envios", { p_limite: TITULOS_POR_LOTE, p_posse_segundos: POSSE_SEGUNDOS });
        if (error) throw new Error(`pegar o lote de envio ao Omie: ${error.message}`);
        return ((data ?? []) as { chave: string; origem: Origem; pedido_por: string | null }[]).map((p) => ({
          chave: p.chave,
          origem: p.origem,
          pedidoPor: p.pedido_por,
        }));
      },
      concluir: async (resultados) => {
        const { error } = await db.rpc("concluir_envios", { p_resultados: resultados });
        if (error) throw new Error(`concluir o lote de envio ao Omie: ${error.message}`);
      },
    },
  });
  if (resumo.enviados > 0) {
    const { error } = await db.rpc("conferir_envios_do_omie");
    if (error) console.error(`conferir envios do Omie depois do lote: ${error.message}`);
  }
  return resumo;
}
