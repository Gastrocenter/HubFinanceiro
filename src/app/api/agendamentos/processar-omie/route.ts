import { handleSchedule } from "@vercel/schedules";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { processarFilaOmie } from "@/sync/fila-omie";

// Agendamento privado (schedule/v1beta): sem URL pública, só o agendador da Vercel chama.
export const maxDuration = 300;

/** Tempo para começar trabalho novo; a folga cobre a página em andamento. Mesmo orçamento da fila do ProDoctor. */
const ORCAMENTO_MS = 180_000;

export const POST = handleSchedule(async (meta) => {
  const resumo = await processarFilaOmie({ db: criarClienteAdmin(), prazoFinal: Date.now() + ORCAMENTO_MS });
  const porResultado = Object.groupBy(resumo.processados, (p) => p.resultado);
  console.log(
    JSON.stringify({
      agendamento: meta.name,
      execucao: meta.executionId,
      concluidos: porResultado.concluido?.length ?? 0,
      pausados: porResultado.pausado?.length ?? 0,
      falhas: porResultado.falhou?.length ?? 0,
    }),
  );
});
