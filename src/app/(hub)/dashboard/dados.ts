import "server-only";
import { cache } from "react";
import { lerSincronizacoes } from "@/conferencia/ler-sincronizacoes";
import { hojeEmSaoPaulo, mesDe, somarMeses, type Aba, type Mes } from "@/dominio/selecao";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { montarIndicadores, type IndicadoresDoMes, type TempoDeRecebimento } from "@/dominio/indicadores-financeiros";
import { somarValores } from "@/dominio/valor";
import { montarResultado, type Resultado, type TotalDoResultado } from "@/contas/resultado";
import { periodoDoMes } from "@/contas/periodo";
import type { RealizadoDoMes } from "@/contas/entradas-e-saidas";
import type { CategoriaRealizada } from "@/contas/cascata";
import type { LinhaDeConta } from "@/contas/consultar-contas";
import type { ContaEmAberto } from "@/painel/acoes";
import { INICIO_DO_DRE, mesesParciais, type Dre, type ProducaoSemRepasse, type Regime } from "@/dre/dre";
import { lerTudo } from "@/lib/ler-tudo";
import { totaisDaReceita, type LinhaDoResumoDeReceita, type TotaisDaReceita } from "@/receita/totais-da-receita";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { FONTES_DO_INDICADOR, type ChaveDoIndicador } from "@/painel/indicador-em-foco";
import { lerDre, lerProducaoSemRepasse } from "../dre/dados";

/** "2026-11": o mês de hoje no fuso da clínica, para marcar o mês que ainda está em andamento. */
export const mesCorrente = () => mesDe(hojeEmSaoPaulo());

export type ReceitaDoMes = TotaisDaReceita;

/** Uma linha do `resumo_receita` com o id do profissional (nulo no total, na unidade e no profissional sem de-para). */
export type LinhaDaReceita = LinhaDoResumoDeReceita & { id: number | null };

/**
 * O `resumo_receita` de um mês na aba, lido uma vez por requisição: a receita, a contagem de profissionais e a tabela de
 * produção saem da mesma leitura (antes eram duas chamadas iguais por mês).
 */
export const lerResumoDaReceita = cache(async (mes: string, aba: Aba = "todas"): Promise<LinhaDaReceita[]> => {
  const { data, error } = await criarClienteAdmin().rpc("resumo_receita", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(error.message);
  return (data ?? []) as LinhaDaReceita[];
});

/** Totais de receita de um mês na aba (o mesmo `resumo_receita` da tela de receita), então os números batem com ela. */
export const lerReceitaDoMes = cache(
  async (mes: string, aba: Aba = "todas"): Promise<ReceitaDoMes> => totaisDaReceita(mes, await lerResumoDaReceita(mes, aba)),
);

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
export const lerContasEmAberto = cache(async (aba: Aba, hoje: string, ate: string): Promise<ContaEmAberto[]> => {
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
});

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

/** Dias de calendário entre duas datas ISO ("2026-11-10" → "2026-11-20" = 10), em UTC para não sofrer fuso. */
const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** Profissionais que fizeram procedimento no mês (a linha "profissional" do `resumo_receita`). Sem de-para fica fora. */
export const lerProfissionaisDoMes = cache(async (mes: string, aba: Aba): Promise<number> =>
  (await lerResumoDaReceita(mes, aba)).filter((l) => l.agrupamento === "profissional" && l.id !== null).length,
);

/**
 * Recebimentos baixados no mês, para o prazo médio: dias entre vencimento e baixa, com o valor efetivado como peso.
 * Lê pelos mesmos filtros da página de contas (efetivação no mês, já recebidas).
 */
export const lerPrazosDoMes = cache(async (mes: string, aba: Aba): Promise<TempoDeRecebimento[]> => {
  const { de, ate } = periodoDoMes(mes);
  const db = criarClienteAdmin();
  const p = {
    p_natureza: "receber",
    p_aba: aba,
    p_de: de,
    p_ate: ate,
    p_tipo_data: "efetivacao",
    p_situacoes: ["efetivada"],
    p_categorias: [],
    p_fornecedor: null,
    p_hoje: hojeEmSaoPaulo(),
  };
  const linhas = await lerTudo<LinhaDeConta>(
    (inicio, fim) => db.rpc("listar_contas", p).order("id").range(inicio, fim),
    `prazos de recebimento de ${mes}`,
  );
  return linhas.flatMap((l) => {
    if (!l.data_vencimento || !l.data_efetivacao) return [];
    const valor = arredondarParaCentavos(l.efetivado);
    if (valor <= 0n) return [];
    return [{ dias: diasEntre(l.data_vencimento, l.data_efetivacao), valor }];
  });
});

/** Os meses de `de` a `ate`, inclusive, em ordem. */
function mesesEntre(de: Mes, ate: Mes): Mes[] {
  const meses: Mes[] = [];
  for (let m = de; m <= ate; m = somarMeses(m, 1)) meses.push(m);
  return meses;
}

/** O DRE de um intervalo numa leitura só, guardado por requisição (a chave é texto: uma lista não serviria ao `cache`). */
export const lerDreDoIntervalo = cache(
  (aba: Aba, de: Mes, ate: Mes, regime: Regime = "caixa"): Promise<Dre> => lerDre(aba, mesesEntre(de, ate), regime),
);

/**
 * O mês, se ainda for parcial na competência (issue 50): procedimento sem repasse a menos de três meses de hoje. `null`
 * quando o repasse já fechou ou o mês não tem procedimento nos convênios em que a clínica paga o médico.
 */
export const lerMesParcial = cache(
  async (mes: Mes, aba: Aba): Promise<ProducaoSemRepasse | null> =>
    mesesParciais(await lerProducaoSemRepasse(aba, [mes]), mesCorrente())[0] ?? null,
);

/** O que ler além da receita. `dre` é a leitura já começada (vários meses dividem uma), ou `null` para não ler. */
type Fontes = { dre: Promise<Dre> | null; categorias: boolean; prazos: boolean };

/**
 * Os indicadores do mês e da aba, juntando as fontes que o Hub já tem: receita (competência), DRE
 * gerencial (no regime escolhido, para a margem de contribuição e o ponto de equilíbrio), contas pagas (caixa, sem investimento e
 * retirada) e recebimentos (para o prazo médio). O que não tem fonte — a ocupação — chega como `null` em vez de
 * estimativa. Fonte que não foi lida também chega como `null`: só a tendência faz isso, e ela só mostra um indicador.
 */
async function montarIndicadoresDoMes(mes: Mes, aba: Aba, fontes: Fontes): Promise<IndicadoresDoMes> {
  const [receita, dre, categorias, prazos, profissionais] = await Promise.all([
    lerReceitaDoMes(mes, aba),
    mes < INICIO_DO_DRE ? null : fontes.dre,
    fontes.categorias ? lerRealizadoPorCategoria(mes, aba) : null,
    fontes.prazos ? lerPrazosDoMes(mes, aba) : null,
    lerProfissionaisDoMes(mes, aba),
  ]);

  // Custo operacional pago no mês: tudo que é despesa do resultado, sem investimento e retirada (abaixo da linha).
  const custos = (categorias ?? []).filter((c) => c.natureza === "pagar" && !c.abaixoDaLinha).map((c) => c.total);

  return montarIndicadores({
    mes,
    bruto: receita.bruto,
    glosa: receita.glosa,
    liquido: receita.liquido,
    procedimentos: receita.procedimentos,
    dre: dre && {
      receitaOperacional: dre.receitaOperacional[mes],
      custosVariaveis: dre.custosVariaveis[mes],
      despesasVariaveis: dre.despesasVariaveis[mes],
      despesasFixas: dre.despesasTotais[mes],
    },
    custos: custos.length === 0 ? null : somarValores(custos),
    prazos,
    profissionaisAtivos: profissionais === 0 ? null : profissionais,
  });
}

/**
 * Todos os indicadores de um mês: o Dashboard lê assim o mês escolhido e o comparado, e o assistente, mês a mês. O
 * regime só muda o que vem do DRE (margem de contribuição e ponto de equilíbrio); o assistente fica no caixa.
 */
export const lerIndicadoresDoMes = cache(
  async (mes: Mes, aba: Aba, regime: Regime = "caixa"): Promise<IndicadoresDoMes> =>
    montarIndicadoresDoMes(mes, aba, {
      dre: mes < INICIO_DO_DRE ? null : lerDreDoIntervalo(aba, mes, mes, regime),
      categorias: true,
      prazos: true,
    }),
);

/** Quantos meses a tendência dos indicadores mostra, terminando no mês escolhido. */
export const MESES_DA_TENDENCIA = 6;

/**
 * A tendência de um indicador: os últimos meses até o escolhido, lendo só as fontes dele (`FONTES_DO_INDICADOR`), com
 * um DRE para o intervalo todo. Antes o Dashboard lia tudo de oito meses de uma vez e, num banco frio, passou do
 * limite de 8 s (23/12/2026). Só serve para `INDICADORES[chave]`: os outros campos podem chegar vazios.
 */
export const lerTendencia = cache(async (
  mes: Mes,
  aba: Aba,
  chave: ChaveDoIndicador,
  regime: Regime = "caixa",
): Promise<{ mes: Mes; indicadores: IndicadoresDoMes }[]> => {
  const meses = mesesEntre(somarMeses(mes, 1 - MESES_DA_TENDENCIA), mes);
  const usa = FONTES_DO_INDICADOR[chave];
  const comDre = meses.filter((m) => m >= INICIO_DO_DRE);
  const dre = usa.includes("dre") && comDre.length > 0 ? lerDreDoIntervalo(aba, comDre[0], comDre.at(-1)!, regime) : null;
  const fontes: Fontes = { dre, categorias: usa.includes("categorias"), prazos: usa.includes("prazos") };
  const lidos = await Promise.all(meses.map((m) => montarIndicadoresDoMes(m, aba, fontes)));
  return meses.map((m, n) => ({ mes: m, indicadores: lidos[n] }));
});
