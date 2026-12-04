import "server-only";
import { cache } from "react";
import type { Aba } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import type { LinhaDoMovimento, MovimentoDaConta, MovimentoDoPeriodo } from "@/contas-correntes/contas-correntes";

/** O movimento do período por conta corrente e natureza (issue 40). */
export const lerMovimentoPorConta = cache(async (aba: Aba, de: string, ate: string): Promise<LinhaDoMovimento[]> => {
  const { data, error } = await criarClienteAdmin().rpc("movimento_por_conta_corrente", { p_aba: aba, p_de: de, p_ate: ate });
  if (error) throw new Error(`movimento por conta corrente: ${error.message}`);
  return (data ?? []) as LinhaDoMovimento[];
});

/** Os movimentos de uma conta corrente no período, sem paciente. */
export async function lerMovimentosDaConta(aba: Aba, de: string, ate: string, conta: string): Promise<MovimentoDaConta[]> {
  const db = criarClienteAdmin();
  return lerTudo<MovimentoDaConta>(
    (inicio, fim) => db.rpc("movimentos_da_conta_corrente", { p_aba: aba, p_de: de, p_ate: ate, p_conta: conta }).range(inicio, fim),
    `movimentos de ${conta}`,
  );
}

/** Os movimentos do período no layout da planilha da clínica (issue 42), de uma conta ou de todas. */
export async function lerMovimentosDoPeriodo(aba: Aba, de: string, ate: string, conta: string | null): Promise<MovimentoDoPeriodo[]> {
  const db = criarClienteAdmin();
  return lerTudo<MovimentoDoPeriodo>(
    (inicio, fim) => db.rpc("movimentos_do_periodo", { p_aba: aba, p_de: de, p_ate: ate, p_conta: conta }).range(inicio, fim),
    `movimentos de ${de} a ${ate}`,
  );
}
