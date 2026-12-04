import { handleSchedule } from "@vercel/schedules";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { diaEmSaoPaulo, enfileirarVarreduraOmie } from "@/sync/fila-omie";

// Agendamento privado (schedule/v1beta): sem URL pública, só o agendador da Vercel chama.
export const maxDuration = 60;

/** Varredura diária do Omie (issue 24): enfileira a leitura de cada app com credencial. A fila faz o resto. */
export const POST = handleSchedule(async (meta) => {
  const dia = diaEmSaoPaulo(meta.scheduledAt);
  const enfileirados = await enfileirarVarreduraOmie(criarClienteAdmin(), dia);
  console.log(JSON.stringify({ agendamento: meta.name, execucao: meta.executionId, dia, enfileirados }));
});
