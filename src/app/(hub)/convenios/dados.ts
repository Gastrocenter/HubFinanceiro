import "server-only";
import { cache } from "react";
import type { Aba } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { LinhaDoConvenio } from "@/convenios/convenios";

/** Convênios no mês e na aba (issue 36): produção e o que ainda deve. */
export const lerConvenios = cache(async (mes: string, aba: Aba): Promise<LinhaDoConvenio[]> => {
  const { data, error } = await criarClienteAdmin().rpc("producao_por_convenio", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(`convênios de ${mes}: ${error.message}`);
  return (data ?? []) as LinhaDoConvenio[];
});
