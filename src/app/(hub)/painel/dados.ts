import "server-only";
import { cache } from "react";
import { lerSincronizacoes } from "@/conferencia/ler-sincronizacoes";
import type { ValorExato } from "@/dominio/valor";
import { hojeEmSaoPaulo, mesDe, type Aba } from "@/dominio/selecao";
import { montarResultado, type Resultado, type TotalDoResultado } from "@/contas/resultado";
import type { RealizadoDoMes } from "@/contas/entradas-e-saidas";
import type { CategoriaRealizada } from "@/contas/cascata";
import type { LinhaDeConta } from "@/contas/consultar-contas";
import type { ContaEmAberto } from "@/painel/acoes";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/** Meses no gráfico de receita do painel. */
export const MESES_NO_GRAFICO = 6;

/** "2026-11": o mês de hoje no fuso da clínica, para marcar o mês que ainda está em andamento. */
export const mesCorrente = () => mesDe(hojeEmSaoPaulo());

export type ReceitaDoMes = { mes: string; bruto: ValorExato; glosa: ValorExato; liquido: ValorExato; procedimentos: number };

type LinhaDoResumo = { agrupamento: string; linhas: number; bruto: string; glosa: string; liquido: string };

/**
 * Totais de receita de um mês (linha "total" do mesmo `resumo_receita` da tela de receita, aba Todas), então os números
 * batem com ela. `cache` divide a leitura entre o indicador, a comparação e o gráfico.
 */
export const lerReceitaDoMes = cache(async (mes: string): Promise<ReceitaDoMes> => {
  const { data, error } = await criarClienteAdmin().rpc("resumo_receita", { p_mes: mes });
  if (error) throw new Error(error.message);
  const total = ((data ?? []) as LinhaDoResumo[]).find((l) => l.agrupamento === "total");
  return {
    mes,
    bruto: total?.bruto ?? "0",
    glosa: total?.glosa ?? "0",
    liquido: total?.liquido ?? "0",
    procedimentos: total?.linhas ?? 0,
  };
});

/** Totais dos últimos meses com receita, do mais antigo ao mais recente. */
export const lerReceitaPorMes = cache(async (): Promise<ReceitaDoMes[]> => {
  const { data: meses, error } = await criarClienteAdmin().rpc("meses_com_receita");
  if (error) throw new Error(error.message);
  const recentes = ((meses ?? []) as string[]).slice(0, MESES_NO_GRAFICO).reverse();
  return Promise.all(recentes.map((mes) => lerReceitaDoMes(mes)));
});

export type RepasseDoMes = { mes: string; centavos: string; titulos: number };

/** Total a pagar de um mês de repasse, em centavos já arredondados por título (como na tela de repasses). */
export const lerRepasseDoMes = cache(async (mes: string, aba: Aba = "todas"): Promise<RepasseDoMes> => {
  const { data, error } = await criarClienteAdmin().rpc("resumo_repasses", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(error.message);
  const total = ((data ?? []) as { agrupamento: string; titulos: number; total_centavos: string }[]).find(
    (l) => l.agrupamento === "total",
  );
  return { mes, centavos: total?.total_centavos ?? "0", titulos: total?.titulos ?? 0 };
});

/** O mês de repasse mais recente. */
export async function lerRepasseMaisRecente(): Promise<RepasseDoMes | null> {
  const { data: meses, error } = await criarClienteAdmin().rpc("meses_com_repasse");
  if (error) throw new Error(error.message);
  const mes = ((meses ?? []) as string[])[0];
  return mes ? lerRepasseDoMes(mes) : null;
}

/** Quantas pendências estão abertas na conferência. */
export async function contarPendenciasAbertas(): Promise<number> {
  const db = criarClienteAdmin();
  const { count, error } = await db.from("pendencias").select("id", { count: "exact", head: true }).eq("estado", "aberta");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Rotas do agendamento em dia e paradas (mais de 24 h sem concluir). */
export async function lerSaudeDasSincronizacoes(): Promise<{ total: number; paradas: string[] }> {
  const status = await lerSincronizacoes(criarClienteAdmin(), new Date());
  const variasEmpresas = new Set(status.map((s) => s.empresa)).size > 1;
  return {
    total: status.length,
    paradas: status.filter((s) => s.parado).map((s) => (variasEmpresas ? `${s.nome} (${s.empresa})` : s.nome)),
  };
}

/** O resultado do mês na aba (issue 16), somado no banco e montado em `montarResultado`. */
export const lerResultado = cache(async (mes: string, aba: Aba): Promise<Resultado> => {
  // O "hoje" vem daqui, o mesmo da tela, e não do relógio do banco.
  const { data, error } = await criarClienteAdmin().rpc("resultado_do_mes", { p_mes: mes, p_aba: aba, p_hoje: hojeEmSaoPaulo() });
  if (error) throw new Error(error.message);
  type Linha = Omit<TotalDoResultado, "abaixoDaLinha"> & { abaixo_da_linha: boolean };
  return montarResultado(((data ?? []) as Linha[]).map(({ abaixo_da_linha, ...l }) => ({ ...l, abaixoDaLinha: abaixo_da_linha })));
});

/** Entradas e saídas realizadas por mês e unidade (issue 17), com as exclusões do resultado. */
export const lerRealizadoPorMes = cache(async (aba: Aba, de: string, ate: string): Promise<RealizadoDoMes[]> => {
  const { data, error } = await criarClienteAdmin().rpc("realizado_por_mes", { p_aba: aba, p_de: de, p_ate: ate });
  if (error) throw new Error(error.message);
  return (data ?? []) as RealizadoDoMes[];
});

/** O realizado do mês por categoria (issues 17 e 18), com as exclusões do resultado. */
export const lerRealizadoPorCategoria = cache(async (mes: string, aba: Aba): Promise<CategoriaRealizada[]> => {
  const { data, error } = await criarClienteAdmin().rpc("realizado_por_categoria", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(error.message);
  type Linha = { natureza: CategoriaRealizada["natureza"]; categoria: string; categoria_slug: string; abaixo_da_linha: boolean; contas: number; total: string };
  return ((data ?? []) as Linha[]).map((l) => ({
    natureza: l.natureza,
    categoria: l.categoria,
    categoriaSlug: l.categoria_slug,
    abaixoDaLinha: l.abaixo_da_linha,
    contas: l.contas,
    total: l.total,
  }));
});

/**
 * Contas em aberto com vencimento até `ate` (issue 19), pela mesma `listar_contas` das páginas de contas: o total de um
 * cartão do quadro é o total que a página mostra com o mesmo filtro.
 */
export async function lerContasEmAberto(aba: Aba, hoje: string, ate: string): Promise<ContaEmAberto[]> {
  const db = criarClienteAdmin();
  const porNatureza = await Promise.all(
    (["pagar", "receber"] as const).map(async (natureza) => {
      const p = {
        p_natureza: natureza,
        p_aba: aba,
        p_de: "2000-01-01",
        p_ate: ate,
        p_tipo_data: "vencimento",
        p_situacoes: ["aberta", "vencida"],
        p_categorias: [],
        p_fornecedor: null,
        p_hoje: hoje,
      };
      const linhas = await lerTudo<LinhaDeConta>((de, a) => db.rpc("listar_contas", p).range(de, a), `contas a ${natureza} em aberto`);
      return linhas
        .filter((l) => l.data_vencimento !== null)
        .map((l) => ({
          id: l.id,
          natureza,
          vencimento: l.data_vencimento!,
          valor: l.valor,
          categoria: l.categoria,
          categoriaSlug: l.categoria_slug,
          fornecedor: l.fornecedor,
        }));
    }),
  );
  return porNatureza.flat();
}

/** Pendências abertas: todas (a lista da conferência) e, dentro delas, as de item sem categoria (cartão próprio). */
export async function contarPendenciasPorTipo(): Promise<{ todas: number; semCategoria: number }> {
  const db = criarClienteAdmin();
  const contar = async (soSemCategoria: boolean) => {
    let q = db.from("pendencias").select("id", { count: "exact", head: true }).eq("estado", "aberta");
    if (soSemCategoria) q = q.eq("tipo", "item_sem_categoria");
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [todas, semCategoria] = await Promise.all([contar(false), contar(true)]);
  return { todas, semCategoria };
}
