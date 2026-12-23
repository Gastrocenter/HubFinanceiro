import { formatarCentavos } from "@/dominio/formatar-reais";
import { coberturaDoEquilibrio, PREMISSAS, type IndicadoresDoMes, type Percentual } from "@/dominio/indicadores-financeiros";
import { variacao } from "@/dominio/variacao";

/**
 * Os oito indicadores do Dashboard, um de cada vez (issue 54). Taxa de ocupação saiu: o Hub não recebe a agenda e o
 * cartão estava sempre vazio. Faturamento bruto e margem líquida viraram detalhe do faturamento e do EBITDA.
 */
export const CHAVES_DOS_INDICADORES = ["faturamento", "margem", "ebitda", "equilibrio", "ticket", "glosa", "prazo", "produtividade"] as const;
export type ChaveDoIndicador = (typeof CHAVES_DOS_INDICADORES)[number];
/**
 * Os que já são números do topo do Dashboard (redesenho de 23/12/2026): o cartão abre o detalhe deles aqui, mas a lista
 * não os repete. A lista mostra os outros seis, com o EBITDA por último enquanto a fórmula está em revisão (issue 55).
 */
export const INDICADORES_DO_TOPO: readonly ChaveDoIndicador[] = ["faturamento", "margem"];
export const CHAVES_DA_LISTA: readonly ChaveDoIndicador[] = ["equilibrio", "ticket", "glosa", "prazo", "produtividade", "ebitda"];
export const INDICADOR_PADRAO: ChaveDoIndicador = "equilibrio";

/** O indicador do endereço (`?indicador=`); qualquer outra coisa volta ao padrão. */
/** O que um indicador lê além da receita do mês, que todos usam (e que diz se o mês tem produção). */
export type FonteDoIndicador = "dre" | "categorias" | "prazos";

/**
 * As fontes de cada indicador, pelas fórmulas de `montarIndicadores`: a tendência lê só estas, mês a mês, em vez de tudo.
 * Margem e ponto de equilíbrio vêm do DRE; o EBITDA, das contas pagas por categoria; o prazo médio, dos recebimentos.
 */
export const FONTES_DO_INDICADOR: Record<ChaveDoIndicador, readonly FonteDoIndicador[]> = {
  faturamento: [],
  margem: ["dre"],
  ebitda: ["categorias"],
  equilibrio: ["dre"],
  ticket: [],
  glosa: [],
  prazo: ["prazos"],
  produtividade: [],
};

export function lerIndicadorEscolhido(valor: string | undefined): ChaveDoIndicador {
  return CHAVES_DOS_INDICADORES.includes(valor as ChaveDoIndicador) ? (valor as ChaveDoIndicador) : INDICADOR_PADRAO;
}

/** Como o eixo do gráfico escreve o número (só geometria; o texto exato vem de `valor`). */
export type Unidade = "reais" | "porcento" | "dias" | "numero";

/** "Subir é bom" ou "subir é ruim": decide a cor do sentido, nunca o sinal. */
export type Polaridade = "positiva" | "negativa";

export type Comparacao = { sentido: "alta" | "queda" | "igual"; texto: string };

export type LeituraDoIndicador = {
  /** Já formatado, ou "—" quando não há fonte. */
  valor: string;
  /** Para a altura do gráfico; `null` sem dado. Reais em reais, porcentagem em pontos (43,0), dias, número. */
  numero: number | null;
  /** Uma frase que explica o número do mês, ou por que ele está vazio. */
  detalhe: string;
};

export type Indicador = {
  chave: ChaveDoIndicador;
  rotulo: string;
  unidade: Unidade;
  polaridade: Polaridade;
  /** Como a conta é feita, para quem lê poder discordar. */
  premissa: string;
  /** A tela dona do número. */
  dona: { caminho: string; rotulo: string };
  /** Um aviso que acompanha o número enquanto a conta não está validada. */
  aviso?: string;
  ler(i: IndicadoresDoMes): LeituraDoIndicador;
  comparar(atual: IndicadoresDoMes, anterior: IndicadoresDoMes): Comparacao | null;
};

const MENOS = "−";
const premissa = (rotulo: string) => PREMISSAS.find((p) => p.rotulo === rotulo)?.texto ?? "";
const reais = (centavos: bigint | null) => (centavos === null ? "—" : formatarCentavos(centavos));
const emReais = (centavos: bigint | null) => (centavos === null ? null : Number(centavos) / 100);
const decimal = (n: number, casas: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const sentidoDe = (n: number): Comparacao["sentido"] => (n > 0 ? "alta" : n < 0 ? "queda" : "igual");
const comSinal = (n: number, texto: string) => (n > 0 ? `+${texto}` : n < 0 ? `${MENOS}${texto}` : texto);

/** Sem produção no mês comparado, não há base: a comparação some em vez de mostrar +100%. */
const temBase = (anterior: IndicadoresDoMes) => anterior.procedimentos > 0;

export function compararReais(atual: bigint | null, anterior: bigint | null): Comparacao | null {
  if (atual === null || anterior === null) return null;
  const v = variacao(atual, anterior);
  if (v.sentido === null) return null;
  return { sentido: v.sentido, texto: v.percentual === "—" ? v.diferenca : `${v.percentual} (${v.diferenca})` };
}

export function compararPontos(atual: Percentual | null, anterior: Percentual | null): Comparacao | null {
  if (atual === null || anterior === null) return null;
  const pontos = Math.round((atual.fracao - anterior.fracao) * 1000) / 10;
  return { sentido: sentidoDe(pontos), texto: `${comSinal(pontos, decimal(Math.abs(pontos), 1))} p.p.` };
}

export function compararDias(atual: number | null, anterior: number | null): Comparacao | null {
  if (atual === null || anterior === null) return null;
  const d = atual - anterior;
  const n = Math.abs(d);
  return { sentido: sentidoDe(d), texto: `${comSinal(d, String(n))} ${n === 1 ? "dia" : "dias"}` };
}

export function compararNumero(atual: number | null, anterior: number | null): Comparacao | null {
  if (atual === null || anterior === null || anterior === 0) return null;
  const p = Math.round(((atual - anterior) / anterior) * 100);
  return { sentido: sentidoDe(p), texto: `${comSinal(p, String(Math.abs(p)))}%` };
}

const pontos = (p: Percentual | null) => (p === null ? null : Math.round(p.fracao * 1000) / 10);
const procedimentos = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "procedimento" : "procedimentos"}`;

export const INDICADORES: Record<ChaveDoIndicador, Indicador> = {
  faturamento: {
    chave: "faturamento",
    rotulo: "Faturamento líquido",
    unidade: "reais",
    polaridade: "positiva",
    premissa:
      "Soma dos procedimentos do mês, na competência da receita, menos a glosa e mais o recuperado. É a receita sobre a qual as margens são calculadas.",
    dona: { caminho: "/receita", rotulo: "Ver a receita" },
    ler: (i) => ({
      valor: reais(i.liquido),
      numero: emReais(i.liquido),
      detalhe: `Bruto ${reais(i.bruto)} menos ${reais(i.glosa)} de glosa · ${procedimentos(i.procedimentos)}`,
    }),
    comparar: (a, b) => (temBase(b) ? compararReais(a.liquido, b.liquido) : null),
  },
  margem: {
    chave: "margem",
    rotulo: "Margem de contribuição",
    unidade: "porcento",
    polaridade: "positiva",
    premissa: premissa("Margem de contribuição"),
    dona: { caminho: "/dre", rotulo: "Abrir o DRE" },
    ler: (i) => ({
      valor: i.percentualDeContribuicao?.texto ?? "—",
      numero: pontos(i.percentualDeContribuicao),
      detalhe:
        i.margemDeContribuicao === null
          ? "Ainda sem cálculo: o DRE gerencial não tem esse mês."
          : i.percentualDeContribuicao === null
            ? "Ainda sem cálculo: nenhuma receita operacional foi recebida neste mês."
            : `${reais(i.margemDeContribuicao)} sobram depois dos custos e despesas variáveis.`,
    }),
    comparar: (a, b) => (temBase(b) ? compararPontos(a.percentualDeContribuicao, b.percentualDeContribuicao) : null),
  },
  ebitda: {
    chave: "ebitda",
    rotulo: "EBITDA gerencial",
    unidade: "reais",
    polaridade: "positiva",
    premissa: `${premissa("EBITDA gerencial")} Margem líquida: ${premissa("Margem líquida")}`,
    dona: { caminho: "/dre", rotulo: "Abrir o DRE" },
    aviso:
      "Em revisão (issue 55): a conta junta o faturamento por competência com as contas pagas por caixa, que incluem o repasse de meses anteriores. Use com cuidado até a fórmula ser validada.",
    ler: (i) => ({
      valor: reais(i.ebitda),
      numero: emReais(i.ebitda),
      detalhe:
        i.ebitda === null
          ? "Ainda sem cálculo: nenhuma conta foi paga neste mês."
          : `Margem líquida ${i.margemLiquida?.texto ?? "—"} sobre o faturamento líquido.`,
    }),
    comparar: (a, b) => (temBase(b) ? compararReais(a.ebitda, b.ebitda) : null),
  },
  equilibrio: {
    chave: "equilibrio",
    rotulo: "Ponto de equilíbrio",
    unidade: "reais",
    polaridade: "negativa",
    premissa: premissa("Ponto de equilíbrio"),
    dona: { caminho: "/dre", rotulo: "Abrir o DRE" },
    ler: (i) => {
      const cobertura = coberturaDoEquilibrio(i);
      return {
        valor: reais(i.pontoDeEquilibrio),
        numero: emReais(i.pontoDeEquilibrio),
        detalhe:
          i.pontoDeEquilibrio === null
            ? "Ainda sem cálculo: precisa de margem de contribuição positiva e de despesas fixas pagas no mês."
            : cobertura !== null && cobertura >= 1
              ? "A receita operacional do mês ainda não cobre as despesas fixas."
              : `A receita operacional do mês cobre as despesas fixas; o equilíbrio é ${Math.round((cobertura ?? 0) * 100)}% dela.`,
      };
    },
    comparar: (a, b) => (temBase(b) ? compararReais(a.pontoDeEquilibrio, b.pontoDeEquilibrio) : null),
  },
  ticket: {
    chave: "ticket",
    rotulo: "Ticket médio",
    unidade: "reais",
    polaridade: "positiva",
    premissa: "Faturamento líquido dividido pelo número de procedimentos do mês.",
    dona: { caminho: "/receita", rotulo: "Ver a receita" },
    ler: (i) => ({ valor: reais(i.ticketMedio), numero: emReais(i.ticketMedio), detalhe: `${procedimentos(i.procedimentos)} no mês.` }),
    comparar: (a, b) => (temBase(b) ? compararReais(a.ticketMedio, b.ticketMedio) : null),
  },
  glosa: {
    chave: "glosa",
    rotulo: "Glosa",
    unidade: "porcento",
    polaridade: "negativa",
    premissa: "Glosa sobre o faturamento bruto do mês, na competência da receita.",
    dona: { caminho: "/convenios", rotulo: "Ver os convênios" },
    ler: (i) => ({ valor: i.taxaDeGlosa?.texto ?? "—", numero: pontos(i.taxaDeGlosa), detalhe: `${reais(i.glosa)} glosados no mês.` }),
    comparar: (a, b) => (temBase(b) ? compararPontos(a.taxaDeGlosa, b.taxaDeGlosa) : null),
  },
  prazo: {
    chave: "prazo",
    rotulo: "Prazo médio de recebimento",
    unidade: "dias",
    polaridade: "negativa",
    premissa: premissa("Prazo médio de recebimento"),
    dona: { caminho: "/contas/receber", rotulo: "Ver contas a receber" },
    ler: (i) => ({
      valor: i.pmrDias === null ? "—" : `${i.pmrDias} ${i.pmrDias === 1 ? "dia" : "dias"}`,
      numero: i.pmrDias,
      detalhe: i.pmrDias === null ? "Sem recebimentos baixados no mês." : "Do vencimento à baixa, ponderado pelo valor recebido.",
    }),
    comparar: (a, b) => compararDias(a.pmrDias, b.pmrDias),
  },
  produtividade: {
    chave: "produtividade",
    rotulo: "Produtividade",
    unidade: "numero",
    polaridade: "positiva",
    premissa: "Procedimentos do mês divididos pelos profissionais que produziram no mês.",
    dona: { caminho: "/medicos", rotulo: "Ver os médicos" },
    ler: (i) => {
      const p = i.produtividade;
      return {
        valor: p.procedimentosPorProfissional === null ? "—" : `${p.procedimentosPorProfissional} proc./prof.`,
        numero: p.procedimentosPorProfissional,
        detalhe: p.profissionais === null ? "Sem profissional identificado no mês." : `${p.profissionais} profissionais produziram no mês.`,
      };
    },
    comparar: (a, b) =>
      temBase(b) ? compararNumero(a.produtividade.procedimentosPorProfissional, b.produtividade.procedimentosPorProfissional) : null,
  },
};

/** Se a comparação é boa ou ruim para a clínica, para a cor (o sinal e a palavra já dizem o sentido). */
export function tomDaComparacao(c: Comparacao, polaridade: Polaridade): "bom" | "ruim" | "neutro" {
  if (c.sentido === "igual") return "neutro";
  return (c.sentido === "alta") === (polaridade === "positiva") ? "bom" : "ruim";
}
