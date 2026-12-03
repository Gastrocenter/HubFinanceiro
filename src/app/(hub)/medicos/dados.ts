import "server-only";
import { cache } from "react";
import type { Aba } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { montarRanking, type LinhaDeProducao, type Ranking, type RepasseDoProfissional } from "@/medicos/ranking";
import { lerResumoDeRepasses } from "../repasses/dados";

/** A produção por profissional num intervalo de meses (issue 35), na aba. */
export const lerProducaoPorProfissional = cache(async (de: string, ate: string, aba: Aba): Promise<LinhaDeProducao[]> => {
  const { data, error } = await criarClienteAdmin().rpc("producao_por_profissional", { p_mes_de: de, p_mes_ate: ate, p_aba: aba });
  if (error) throw new Error(`produção por profissional: ${error.message}`);
  return (data ?? []) as LinhaDeProducao[];
});

/** O cadastro de profissionais: nome e se é médico. Poucas dezenas de linhas. */
export const lerCadastroDeProfissionais = cache(async () => {
  const { data, error } = await criarClienteAdmin().from("profissionais").select("id, nome, eh_medico");
  if (error) throw new Error(`profissionais: ${error.message}`);
  return (data ?? []) as { id: number; nome: string; eh_medico: boolean | null }[];
});

/** O repasse de cada profissional, mês a mês, pela mesma leitura da tela de repasses. */
export async function lerRepassesDosMeses(meses: string[], aba: Aba): Promise<RepasseDoProfissional[]> {
  const porMes = await Promise.all(meses.map((m) => lerResumoDeRepasses(m, aba)));
  return porMes.flat().filter((l) => l.agrupamento === "profissional");
}

/** O ranking do período: produção, repasse (se o perfil vê) e o cadastro para quem só tem repasse. */
export const lerRanking = cache(async (meses: string[], aba: Aba, verRepasse: boolean): Promise<Ranking> => {
  const [producao, repasses, cadastro] = await Promise.all([
    lerProducaoPorProfissional(meses[0], meses.at(-1)!, aba),
    verRepasse ? lerRepassesDosMeses(meses, aba) : null,
    lerCadastroDeProfissionais(),
  ]);
  return montarRanking(producao, repasses, new Map(cadastro.map((p) => [p.id, p.eh_medico])));
});
