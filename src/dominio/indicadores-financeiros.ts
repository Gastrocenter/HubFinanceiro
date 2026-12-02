import { arredondarParaCentavos } from "./formatar-reais";
import type { ValorExato } from "./valor";

/**
 * Indicadores do painel executivo (faturamento, margem, EBITDA, ponto de equilíbrio, ticket, prazo e glosa).
 *
 * Regra do projeto (ADR-0004): dinheiro nunca vira `number`. Tudo aqui soma e divide em BigInt de centavos; o
 * `number` aparece só em percentual e em contagem, que não são dinheiro, e na fração usada como largura de barra.
 */

/** Um percentual pronto para a tela, com a fração que só serve de geometria (barra de progresso). */
export type Percentual = {
  /** "12,3%" / "−4,0%". */
  texto: string;
  /** 0,123: largura da barra. Geometria, nunca dinheiro. */
  fracao: number;
  /** 1 sobe, −1 desce, 0 estável: orienta o ícone sem depender da cor. */
  sentido: 1 | -1 | 0;
};

/** Uma premissa do cálculo. Aparece na tela junto do número — quem lê decide se concorda com a conta. */
export type Premissa = { rotulo: string; texto: string };

/** Um recebimento já baixado, para o prazo médio: quantos dias levou e quanto pesou. */
export type TempoDeRecebimento = { dias: number; valor: bigint };

/** O que o banco entrega de um mês. `null` = a fonte não tem o dado (e a tela diz isso, não inventa zero). */
export type BaseDoMes = {
  mes: string;
  bruto: ValorExato;
  glosa: ValorExato;
  liquido: ValorExato;
  procedimentos: number;
  /** Repasse médico do mês (competência): o custo direto de quem produz a receita. */
  repasse: ValorExato | null;
  /**
   * Contas pagas no mês — o `pago` do resultado, que já inclui o repasse pago. Serve de custo total no EBITDA; o
   * repasse de competência é descontado dele só para separar a parcela variável no ponto de equilíbrio.
   */
  custos: ValorExato | null;
  /** Recebimentos baixados, para o prazo médio. */
  prazos: readonly TempoDeRecebimento[] | null;
  /** Profissionais que produziram no mês. */
  profissionaisAtivos: number | null;
};

export type IndicadoresDoMes = {
  mes: string;
  /** Centavos. */
  bruto: bigint;
  liquido: bigint;
  glosa: bigint;
  procedimentos: number;
  /** Líquido ÷ procedimentos, em centavos. */
  ticketMedio: bigint | null;
  /** Glosa ÷ bruto. */
  taxaDeGlosa: Percentual | null;
  repasse: bigint | null;
  /** (Líquido − repasse) ÷ líquido. */
  margemBruta: Percentual | null;
  /** EBITDA ÷ líquido. */
  margemLiquida: Percentual | null;
  /** Líquido − repasse − custos pagos. Sem D&A, juros e tributos classificados. */
  ebitda: bigint | null;
  /** Receita líquida necessária para cobrir o custo fixo do mês. `null` se a margem de contribuição é zero ou negativa. */
  pontoDeEquilibrio: bigint | null;
  /** Dias entre vencimento e recebimento, ponderados pelo valor. */
  pmrDias: number | null;
  produtividade: { procedimentosPorProfissional: number | null; profissionais: number | null };
  /** Não existe fonte de agenda no Hub; a tela mostra o vazio em vez de estimar. */
  ocupacao: null;
  premissas: readonly Premissa[];
};

const absoluto = (n: bigint) => (n < 0n ? -n : n);

/** Divisão inteira com arredondamento meio para longe do zero (a mesma regra de `arredondarParaCentavos`). */
export function dividir(n: bigint, d: bigint): bigint {
  if (d === 0n) throw new Error("divisão por zero");
  const negativo = n < 0n !== d < 0n;
  const a = absoluto(n);
  const b = absoluto(d);
  const quociente = (a * 2n + b) / (2n * b);
  return negativo ? -quociente : quociente;
}

/** `parte / todo` em porcentagem com `casas` decimais. `todo` zero devolve `null` (não há o que comparar). */
export function percentual(parte: bigint, todo: bigint, casas = 1): Percentual | null {
  if (todo === 0n) return null;
  const escala = 10n ** BigInt(casas);
  const pontos = dividir(parte * 100n * escala, todo);
  const inteiro = pontos / escala;
  const resto = absoluto(pontos % escala).toString().padStart(casas, "0");
  return {
    texto: `${pontos < 0n ? "−" : ""}${absoluto(inteiro)}${casas > 0 ? `,${resto}` : ""}%`,
    // Number aqui é só para a largura da barra: não é dinheiro.
    fracao: Number(pontos) / Number(100n * escala),
    sentido: pontos > 0n ? 1 : pontos < 0n ? -1 : 0,
  };
}

/** Média de dias ponderada pelo valor recebido. Sem peso (tudo zero), `null`. */
export function prazoMedio(prazos: readonly TempoDeRecebimento[]): number | null {
  const peso = prazos.reduce((s, p) => s + p.valor, 0n);
  if (peso === 0n) return null;
  const dias = prazos.reduce((s, p) => s + BigInt(p.dias) * p.valor, 0n);
  return Number(dividir(dias, peso));
}

export const PREMISSAS: readonly Premissa[] = [
  {
    rotulo: "Margem bruta",
    texto: "Faturamento líquido menos o repasse médico do mês, sobre o líquido. O repasse é tratado como custo direto.",
  },
  {
    rotulo: "Margem líquida",
    texto:
      "EBITDA sobre o faturamento líquido. O Hub ainda não separa depreciação, juros e tributos, então a margem líquida contábil pode ser menor.",
  },
  {
    rotulo: "EBITDA gerencial",
    texto:
      "Faturamento líquido menos as contas pagas no mês (que já incluem o repasse). Não é o EBITDA contábil: depreciação, juros e tributos ainda não estão classificados.",
  },
  {
    rotulo: "Ponto de equilíbrio",
    texto:
      "Custo fixo (contas pagas menos o repasse de competência) dividido pela margem de contribuição (líquido − repasse). Pressupõe o repasse como único custo variável.",
  },
  {
    rotulo: "Prazo médio de recebimento",
    texto: "Dias entre vencimento e baixa, ponderados pelo valor recebido. Mede atraso, não o ciclo competência→caixa.",
  },
];

/**
 * Monta os indicadores de um mês. Cada número é opcional quando a fonte não existe: a tela mostra o vazio com o
 * motivo, em vez de zero (ADR-0004: ausente ≠ zero).
 */
export function montarIndicadores(base: BaseDoMes): IndicadoresDoMes {
  const bruto = arredondarParaCentavos(base.bruto);
  const liquido = arredondarParaCentavos(base.liquido);
  const glosa = arredondarParaCentavos(base.glosa);
  const repasse = base.repasse === null ? null : arredondarParaCentavos(base.repasse);
  const custos = base.custos === null ? null : arredondarParaCentavos(base.custos);

  const ticketMedio = base.procedimentos > 0 ? dividir(liquido, BigInt(base.procedimentos)) : null;

  // Margem de contribuição em centavos: é ela que define o ponto de equilíbrio, sem passar por percentual.
  const contribuicao = repasse === null ? null : liquido - repasse;
  // Custo fixo: o que foi pago menos a parcela variável (repasse). Negativo = o repasse de competência supera o
  // pago do mês; sem base para separar, o ponto de equilíbrio fica vazio em vez de virar número sem sentido.
  const custoFixo = custos === null || repasse === null ? null : custos - repasse;
  const pontoDeEquilibrio =
    custoFixo === null || contribuicao === null || liquido === 0n || contribuicao <= 0n || custoFixo < 0n
      ? null
      : dividir(custoFixo * liquido, contribuicao);

  // EBITDA gerencial: o líquido menos tudo que foi pago no mês (o repasse já está nas contas pagas).
  const ebitda = custos === null ? null : liquido - custos;

  const profissionais = base.profissionaisAtivos;
  const procedimentosPorProfissional =
    profissionais === null || profissionais <= 0 ? null : Number(dividir(BigInt(base.procedimentos), BigInt(profissionais)));

  return {
    mes: base.mes,
    bruto,
    liquido,
    glosa,
    procedimentos: base.procedimentos,
    ticketMedio,
    taxaDeGlosa: percentual(glosa, bruto),
    repasse,
    margemBruta: contribuicao === null ? null : percentual(contribuicao, liquido),
    margemLiquida: ebitda === null ? null : percentual(ebitda, liquido),
    ebitda,
    pontoDeEquilibrio,
    pmrDias: base.prazos === null ? null : prazoMedio(base.prazos),
    produtividade: { procedimentosPorProfissional, profissionais },
    ocupacao: null,
    premissas: PREMISSAS,
  };
}

/** Quanto da receita líquida o ponto de equilíbrio exige: 0,85 = 85% do líquido já cobre os custos. */
export function coberturaDoEquilibrio(i: Pick<IndicadoresDoMes, "liquido" | "pontoDeEquilibrio">): number | null {
  if (i.pontoDeEquilibrio === null || i.liquido === 0n) return null;
  return Number(i.pontoDeEquilibrio) / Number(i.liquido);
}
