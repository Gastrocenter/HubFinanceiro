import { somarMeses, type Mes } from "@/dominio/selecao";
import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { percentual, type Percentual } from "@/dominio/indicadores-financeiros";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import { itemSemUnidade } from "@/contas/unidade-do-plano";

/**
 * DRE gerencial (issue 33), no formato da aba DRE da planilha da clínica (docs/specs/planilhas-da-clinica.md, D1):
 * regime de caixa, um mês por coluna, os grupos do plano gerencial como linhas. A soma é do banco (`dre_do_periodo`);
 * aqui só se dá o sinal, se monta a ordem e se calculam os subtotais.
 */

/** O financeiro passou para o ProDoctor em outubro de 2026; antes disso o Hub não tem as contas (decisão Q2). */
export const INICIO_DO_DRE: Mes = "2026-10";
const MESES_NO_MAXIMO = 12;

/** Os meses do DRE até o escolhido: no máximo 12, nunca antes de outubro de 2026. */
export function mesesDoDre(mes: Mes): Mes[] {
  if (mes < INICIO_DO_DRE) return [mes];
  const meses: Mes[] = [];
  for (let m = mes; m >= INICIO_DO_DRE && meses.length < MESES_NO_MAXIMO; m = somarMeses(m, -1)) meses.unshift(m);
  return meses;
}

/**
 * Caixa: cada conta no mês em que foi paga ou recebida (o padrão). Competência (issue 50): a receita e o repasse médico
 * no mês do atendimento, e as outras contas no mês da inclusão. As regras de cada lado estão em `dre_por_competencia`.
 */
export const REGIMES = ["caixa", "competencia"] as const;
export type Regime = (typeof REGIMES)[number];

/** O regime do endereço (`?regime=`). Qualquer outro valor volta ao caixa. */
export function lerRegime(valor: string | undefined): Regime {
  return valor === "competencia" ? "competencia" : "caixa";
}

/** Quantos meses o repasse leva, na maior parte do valor, para fechar depois do atendimento (dados de 14/12/2026). */
export const MESES_PARA_O_REPASSE_FECHAR = 3;

/** Os procedimentos de um mês nos convênios em que a clínica paga o médico, e quantos ainda não têm repasse. */
export type ProducaoSemRepasse = { mes: Mes; procedimentos: number; semRepasse: number };

/**
 * Os meses da competência ainda parciais: o repasse do atendimento não fechou (menos de três meses até o mês de hoje) e
 * há procedimento sem repasse. Não se estima o que falta (decisão de 23/12/2026); a tela mostra a quantidade.
 */
export function mesesParciais(producao: readonly ProducaoSemRepasse[], mesCorrente: Mes): ProducaoSemRepasse[] {
  return producao.filter((p) => p.semRepasse > 0 && somarMeses(p.mes, MESES_PARA_O_REPASSE_FECHAR) > mesCorrente);
}

export type Secao =
  | "receita_operacional"
  | "receita_nao_operacional"
  | "custo_variavel"
  | "despesa_variavel"
  | "despesa"
  | "investimento"
  | "retirada"
  | "fora";

export type GrupoDoDre = { slug: string; nome: string; secao: Secao; ordem: number };

/** Linha de `dre_do_periodo`. Grupo nulo = item ainda sem grupo. */
export type LinhaDoDre = { mes: Mes; grupo: string | null; item: string; natureza: "pagar" | "receber"; contas: number; total: ValorExato };

export const SEM_GRUPO = "sem-grupo";

export type Valores = Record<Mes, ValorExato>;

export type LinhaDaTabela =
  | { tipo: "grupo"; chave: string; rotulo: string; grupo: string; valores: Valores; total: ValorExato; itens: LinhaDeItem[] }
  | { tipo: "subtotal"; chave: string; rotulo: string; valores: Valores; total: ValorExato; destaque: boolean }
  | { tipo: "percentual"; chave: string; rotulo: string; valores: Record<Mes, Percentual | null>; total: Percentual | null };

export type LinhaDeItem = { chave: string; rotulo: string; grupo: string; item: string; valores: Valores; total: ValorExato };

export type Dre = {
  meses: Mes[];
  linhas: LinhaDaTabela[];
  /** Os subtotais, para os blocos e os indicadores. */
  receitaOperacional: Valores;
  custosVariaveis: Valores;
  despesasVariaveis: Valores;
  /** Os grupos de despesa (administrativas, pessoal, …): a parte fixa do mês. Sem investimento nem retirada. */
  despesasTotais: Valores;
  margemDeContribuicao: Valores;
  antesDoInvestimento: Valores;
  aposOInvestimento: Valores;
  aposARetirada: Valores;
  /** Itens com conta e sem grupo: aparecem numa linha própria e pedem revisão em Categorias. */
  itensSemGrupo: number;
};

/** Receita e receitas não operacionais somam o que entra; o resto, o que sai. O lado contrário entra com sinal trocado. */
const ehReceita = (s: Secao) => s === "receita_operacional" || s === "receita_nao_operacional";

const sinal = (l: LinhaDoDre, receita: boolean) => ((l.natureza === "receber") === receita ? l.total : negarValor(l.total));

const zerados = (meses: Mes[]): Valores => Object.fromEntries(meses.map((m) => [m, "0"]));

function somarPorMes(meses: Mes[], linhas: readonly LinhaDoDre[], receita: boolean): Valores {
  const v = zerados(meses);
  for (const l of linhas) if (l.mes in v) v[l.mes] = somarValores([v[l.mes], sinal(l, receita)]);
  return v;
}

const totalDe = (v: Valores) => somarValores(Object.values(v));

/** a + b − c … por mês. */
function combinar(meses: Mes[], partes: { v: Valores; s: 1 | -1 }[]): Valores {
  return Object.fromEntries(meses.map((m) => [m, somarValores(partes.map((p) => (p.s === 1 ? p.v[m] : negarValor(p.v[m]))))]));
}

export function montarDre(linhasDoBanco: readonly LinhaDoDre[], grupos: readonly GrupoDoDre[], meses: Mes[]): Dre {
  const porGrupo = (slug: string) => linhasDoBanco.filter((l) => l.grupo === slug);
  const linhas: LinhaDaTabela[] = [];

  const linhaDoGrupo = (g: GrupoDoDre): Extract<LinhaDaTabela, { tipo: "grupo" }> => {
    const receita = ehReceita(g.secao);
    const doGrupo = porGrupo(g.slug);
    const itens = [...new Set(doGrupo.map((l) => l.item))]
      .map((item) => {
        const valores = somarPorMes(meses, doGrupo.filter((l) => l.item === item), receita);
        return { chave: `${g.slug}:${item}`, rotulo: item, grupo: g.slug, item, valores, total: totalDe(valores) };
      })
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
    const valores = somarPorMes(meses, doGrupo, receita);
    return { tipo: "grupo", chave: g.slug, rotulo: g.nome, grupo: g.slug, valores, total: totalDe(valores), itens };
  };

  const daSecao = (s: Secao) => grupos.filter((g) => g.secao === s).sort((a, b) => a.ordem - b.ordem).map(linhaDoGrupo);
  const somaDe = (ls: { valores: Valores }[]) => combinar(meses, ls.map((l) => ({ v: l.valores, s: 1 as const })));
  const subtotal = (chave: string, rotulo: string, valores: Valores, destaque = true): LinhaDaTabela => ({
    tipo: "subtotal", chave, rotulo, valores, total: totalDe(valores), destaque,
  });

  const ro = daSecao("receita_operacional");
  const rno = daSecao("receita_nao_operacional");
  const cv = daSecao("custo_variavel");
  const dv = daSecao("despesa_variavel");
  const despesas = daSecao("despesa");
  const investimento = daSecao("investimento");
  const retirada = daSecao("retirada");

  const vRo = somaDe(ro);
  const vRno = somaDe(rno);
  const vCv = somaDe(cv);
  const vDv = somaDe(dv);
  const vDespesas = somaDe(despesas);
  const vInvestimento = somaDe(investimento);
  const vRetirada = somaDe(retirada);

  // Item sem grupo: entra no resultado pelo saldo (o que entrou menos o que saiu), para o total bater com o painel.
  const semGrupo = linhasDoBanco.filter((l) => l.grupo === null);
  const vSemGrupo = somarPorMes(meses, semGrupo, true);

  const margem = combinar(meses, [{ v: vRo, s: 1 }, { v: vCv, s: -1 }, { v: vDv, s: -1 }]);
  const antes = combinar(meses, [{ v: vRo, s: 1 }, { v: vRno, s: 1 }, { v: vCv, s: -1 }, { v: vDv, s: -1 }, { v: vDespesas, s: -1 }, { v: vSemGrupo, s: 1 }]);
  const apos = combinar(meses, [{ v: antes, s: 1 }, { v: vInvestimento, s: -1 }]);
  const final = combinar(meses, [{ v: apos, s: 1 }, { v: vRetirada, s: -1 }]);

  const pct = (v: Valores, base: Valores): LinhaDaTabela => ({
    tipo: "percentual",
    chave: "margem-percentual",
    rotulo: "Margem de contribuição sobre a receita operacional",
    valores: Object.fromEntries(meses.map((m) => [m, percentual(arredondarParaCentavos(v[m]), arredondarParaCentavos(base[m]))])),
    total: percentual(arredondarParaCentavos(totalDe(v)), arredondarParaCentavos(totalDe(base))),
  });

  linhas.push(...ro, ...rno, ...cv, ...dv);
  linhas.push(subtotal("margem", "Margem de contribuição", margem), pct(margem, vRo));
  linhas.push(subtotal("despesas-totais", "Despesas totais", vDespesas, false), ...despesas);
  if (semGrupo.length > 0) {
    linhas.push({
      tipo: "grupo",
      chave: SEM_GRUPO,
      rotulo: "Itens sem grupo do DRE (saldo)",
      grupo: SEM_GRUPO,
      valores: vSemGrupo,
      total: totalDe(vSemGrupo),
      itens: [...new Set(semGrupo.map((l) => l.item))].map((item) => {
        const valores = somarPorMes(meses, semGrupo.filter((l) => l.item === item), true);
        return { chave: `${SEM_GRUPO}:${item}`, rotulo: item, grupo: SEM_GRUPO, item, valores, total: totalDe(valores) };
      }),
    });
  }
  linhas.push(subtotal("antes-do-investimento", "Resultado líquido antes do investimento", antes));
  linhas.push(...investimento, subtotal("apos-o-investimento", "Resultado líquido após o investimento", apos));
  linhas.push(...retirada, subtotal("apos-a-retirada", "Resultado líquido após a retirada", final));

  return {
    meses,
    linhas,
    receitaOperacional: vRo,
    custosVariaveis: vCv,
    despesasVariaveis: vDv,
    despesasTotais: vDespesas,
    margemDeContribuicao: margem,
    antesDoInvestimento: antes,
    aposOInvestimento: apos,
    aposARetirada: final,
    itensSemGrupo: new Set(semGrupo.map((l) => `${l.natureza}:${l.item}`)).size,
  };
}

/** Média dos últimos 3 meses do período (ou de quantos houver), em centavos, meio para longe do zero. */
export function mediaDosUltimos(v: Valores, meses: Mes[], quantos = 3): bigint | null {
  const ultimos = meses.slice(-quantos);
  if (ultimos.length === 0) return null;
  const soma = ultimos.reduce((s, m) => s + arredondarParaCentavos(v[m] ?? "0"), 0n);
  const n = BigInt(ultimos.length);
  const abs = soma < 0n ? -soma : soma;
  const media = (2n * abs + n) / (2n * n);
  return soma < 0n ? -media : media;
}

/** O DRE como planilha, no layout da aba DRE: uma linha por grupo, item e total, uma coluna por mês, e o total. */
export function planilhaDoDre(d: Dre, titulo: string): Planilha {
  const colunas = [titulo, ...d.meses.map(rotuloDoMes), "Total"];
  const valores = (v: Valores, total: ValorExato) => [...d.meses.map((m) => valorParaPlanilha(v[m])), valorParaPlanilha(total)];
  const linhas: string[][] = [];
  for (const l of d.linhas) {
    if (l.tipo === "percentual") {
      linhas.push([l.rotulo, ...d.meses.map((m) => l.valores[m]?.texto ?? ""), l.total?.texto ?? ""]);
    } else if (l.tipo === "subtotal") {
      linhas.push([l.rotulo.toUpperCase(), ...valores(l.valores, l.total)]);
    } else {
      linhas.push([l.rotulo.toUpperCase(), ...valores(l.valores, l.total)]);
      for (const i of l.itens) linhas.push([`   ${i.rotulo}`, ...valores(i.valores, i.total)]);
    }
  }
  return { colunas, linhas };
}

/**
 * Troca do grupo do DRE de um item, como chega do formulário da tela de Categorias. Grupo vazio tira a ligação (o
 * item volta a "sem grupo" e vira pendência). O item já vem sem sufixo: a ligação vale para as três raízes.
 */
export function validarTrocaDeGrupo(
  entrada: { natureza: unknown; item: unknown; grupo: unknown },
  grupos: readonly Pick<GrupoDoDre, "slug">[],
): { ok: true; natureza: "pagar" | "receber"; item: string; grupo: string | null } | { ok: false; erro: string } {
  if (entrada.natureza !== "pagar" && entrada.natureza !== "receber") return { ok: false, erro: "Natureza inválida." };
  const item = typeof entrada.item === "string" ? entrada.item : "";
  if (item.trim() === "" || item !== itemSemUnidade(item)) return { ok: false, erro: "Item inválido." };
  const grupo = typeof entrada.grupo === "string" ? entrada.grupo : "";
  if (grupo === "") return { ok: true, natureza: entrada.natureza, item, grupo: null };
  if (!grupos.some((g) => g.slug === grupo)) return { ok: false, erro: "Esse grupo do DRE não existe." };
  return { ok: true, natureza: entrada.natureza, item, grupo };
}
