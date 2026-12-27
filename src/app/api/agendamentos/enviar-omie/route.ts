import { handleSchedule } from "@vercel/schedules";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { enfileirarEnvioAutomatico, enviarFilaAoOmie } from "@/sync/fila-de-envio-omie";

// Agendamento privado (schedule/v1beta): sem URL pública, só o agendador da Vercel chama.
export const maxDuration = 300;

/** Tempo para começar lote novo; a folga cobre o lote em andamento. Mesmo orçamento das outras filas. */
const ORCAMENTO_MS = 180_000;

/** Issue 57: põe na fila o que o automático deve mandar e envia a fila, inclusive o envio em massa. */
export const POST = handleSchedule(async (meta) => {
  const prazoFinal = Date.now() + ORCAMENTO_MS;
  const db = criarClienteAdmin();
  const enfileirados = await enfileirarEnvioAutomatico(db);
  const resumo = await enviarFilaAoOmie(db, prazoFinal);
  console.log(JSON.stringify({ agendamento: meta.name, execucao: meta.executionId, enfileirados, ...resumo }));
});
