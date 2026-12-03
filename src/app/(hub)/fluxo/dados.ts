import "server-only";
import { cache } from "react";
import type { Aba } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import type { LinhaDoFluxo } from "@/fluxo/fluxo";

/** O fluxo do período na aba (issue 32): realizado, projetado e vencido, somados no banco. */
export const lerFluxo = cache(async (aba: Aba, de: string, ate: string, hoje: string): Promise<LinhaDoFluxo[]> => {
  const db = criarClienteAdmin();
  return lerTudo<LinhaDoFluxo>(
    (inicio, fim) => db.rpc("fluxo_de_caixa", { p_aba: aba, p_de: de, p_ate: ate, p_hoje: hoje }).range(inicio, fim),
    `fluxo de caixa de ${de} a ${ate}`,
  );
});
