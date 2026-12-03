import "server-only";
import { cache } from "react";
import type { Aba } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { comSituacao, type ContasDoLote, type LinhaDoDemonstrativo, type TituloComSituacao } from "@/repasses/situacao";

/** Linha de `resumo_repasses`. */
export type LinhaDoResumoDeRepasses = {
  agrupamento: "total" | "unidade" | "profissional" | "titulo";
  numero_repasse: string | null;
  data_repasse: string | null;
  profissional_id: number | null;
  nome: string;
  eh_medico: boolean | null;
  titulos: number;
  linhas: number;
  total_exato: string;
  total_centavos: string;
};

/** O resumo de repasses de um mês na aba: a mesma leitura da tela de repasses, dividida entre as telas. */
export const lerResumoDeRepasses = cache(async (mes: string, aba: Aba): Promise<LinhaDoResumoDeRepasses[]> => {
  const { data, error } = await criarClienteAdmin().rpc("resumo_repasses", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(`repasses de ${mes}: ${error.message}`);
  return (data ?? []) as LinhaDoResumoDeRepasses[];
});

/** As contas a pagar ligadas a estes lotes pelo `num_repasse` (issue 37). */
export async function lerContasDosLotes(lotes: string[]): Promise<ContasDoLote[]> {
  if (lotes.length === 0) return [];
  const { data, error } = await criarClienteAdmin().rpc("contas_dos_lotes", { p_lotes: lotes });
  if (error) throw new Error(`contas dos lotes de repasse: ${error.message}`);
  return (data ?? []) as ContasDoLote[];
}

/** Os títulos do mês com a situação (pago, a pagar, sem conta) pela conta a pagar do lote. */
export const lerTitulosComSituacao = cache(async (mes: string, aba: Aba): Promise<TituloComSituacao[]> => {
  const titulos = (await lerResumoDeRepasses(mes, aba)).filter((l) => l.agrupamento === "titulo");
  const lotes = [...new Set(titulos.flatMap((t) => (t.numero_repasse ? [t.numero_repasse.trim()] : [])))];
  return comSituacao(titulos, await lerContasDosLotes(lotes));
});

/** O demonstrativo de um profissional (pelo cadastro, ou pelo nome de origem sem de-para) no mês. */
export async function lerDemonstrativo(mes: string, aba: Aba, profissionalId: number | null, nome: string | null) {
  const db = criarClienteAdmin();
  return lerTudo<LinhaDoDemonstrativo>(
    (de, ate) =>
      db
        .rpc("demonstrativo_de_repasse", { p_mes: mes, p_aba: aba, p_profissional_id: profissionalId, p_nome_origem: nome })
        .range(de, ate),
    `demonstrativo de ${mes}`,
  );
}
