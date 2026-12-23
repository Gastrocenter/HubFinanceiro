import "server-only";
import { cache } from "react";
import type { Aba, Mes } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { montarDre, type Dre, type GrupoDoDre, type LinhaDoDre, type ProducaoSemRepasse, type Regime } from "@/dre/dre";

/** Os grupos do DRE, na ordem da planilha da clínica. Lista curta e fixa. */
export const lerGruposDoDre = cache(async (): Promise<GrupoDoDre[]> => {
  const { data, error } = await criarClienteAdmin().from("grupos_do_dre").select("slug, nome, secao, ordem").order("ordem");
  if (error) throw new Error(`grupos do DRE: ${error.message}`);
  return (data ?? []) as GrupoDoDre[];
});

/**
 * O DRE dos meses na aba (issue 33), somado no banco e montado em `montarDre`. Caixa lê `dre_do_periodo`; competência
 * (issue 50), `dre_por_competencia`, com as mesmas colunas.
 */
export const lerDre = cache(async (aba: Aba, meses: Mes[], regime: Regime = "caixa"): Promise<Dre> => {
  const db = criarClienteAdmin();
  const funcao = regime === "caixa" ? "dre_do_periodo" : "dre_por_competencia";
  const [linhas, grupos] = await Promise.all([
    lerTudo<LinhaDoDre>(
      (de, ate) => db.rpc(funcao, { p_aba: aba, p_mes_de: meses[0], p_mes_ate: meses.at(-1)! }).range(de, ate),
      `DRE${regime === "caixa" ? "" : " por competência"} de ${meses[0]} a ${meses.at(-1)}`,
    ),
    lerGruposDoDre(),
  ]);
  return montarDre(linhas, grupos, meses);
});

/** Os procedimentos de cada mês sem repasse, nos convênios em que a clínica paga o médico (issue 50). */
export const lerProducaoSemRepasse = cache(async (aba: Aba, meses: Mes[]): Promise<ProducaoSemRepasse[]> => {
  const { data, error } = await criarClienteAdmin().rpc("producao_sem_repasse", { p_aba: aba, p_mes_de: meses[0], p_mes_ate: meses.at(-1)! });
  if (error) throw new Error(`procedimentos sem repasse: ${error.message}`);
  return ((data ?? []) as { mes: Mes; procedimentos: number; sem_repasse: number }[]).map((l) => ({
    mes: l.mes,
    procedimentos: Number(l.procedimentos),
    semRepasse: Number(l.sem_repasse),
  }));
});

export type ContaDoDre = {
  id: number;
  data_efetivacao: string;
  data_vencimento: string | null;
  natureza: "pagar" | "receber";
  numero: string;
  item: string;
  fornecedor: string | null;
  valor: string;
};

/** As contas de um valor do DRE (grupo, ou item do grupo, num mês), sem paciente. */
export async function lerContasDoDre(aba: Aba, mes: Mes, grupo: string, item: string | null): Promise<ContaDoDre[]> {
  const db = criarClienteAdmin();
  return lerTudo<ContaDoDre>(
    (de, ate) => db.rpc("contas_do_dre", { p_aba: aba, p_mes: mes, p_grupo: grupo, p_item: item }).range(de, ate),
    `contas do DRE (${grupo})`,
  );
}
