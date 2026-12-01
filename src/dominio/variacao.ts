import { formatarCentavos } from "./formatar-reais";

/** Variação de um número contra o mês de comparação (issue 15), pronta para a tela. */
export type Variacao = {
  /** `null` quando não há mês comparado. Junto do sinal e do ícone, para não depender só da cor. */
  sentido: "alta" | "queda" | "igual" | null;
  /** "+R$ 74,07", "−R$ 100,00", "R$ 0,00" ou "—". */
  diferenca: string;
  /** "+8%", "−10%", "0%" ou "—" (sem comparado, ou comparado em zero). */
  percentual: string;
};

/** Sinal de menos tipográfico, que não quebra a linha nem some ao lado do número. */
const MENOS = "−";

const comSinal = (n: bigint, texto: string) => (n > 0n ? `+${texto}` : n < 0n ? `${MENOS}${texto}` : texto);
const absoluto = (n: bigint) => (n < 0n ? -n : n);

/**
 * A variação de `atual` contra `comparado`, os dois em centavos inteiros (já arredondados como a tela mostra). Tudo em
 * bigint, sem ponto flutuante (ADR-0004). O percentual é sobre o tamanho do comparado, arredondado ao inteiro, meio
 * para longe do zero. Nunca divide por zero: comparado em zero dá percentual "—".
 */
export function variacao(atual: bigint | string, comparado: bigint | string | null): Variacao {
  if (comparado === null) return { sentido: null, diferenca: "—", percentual: "—" };
  const diferenca = BigInt(atual) - BigInt(comparado);
  const base = absoluto(BigInt(comparado));
  const sentido = diferenca > 0n ? "alta" : diferenca < 0n ? "queda" : "igual";
  const textoDaDiferenca = comSinal(diferenca, formatarCentavos(absoluto(diferenca)));
  if (base === 0n) return { sentido, diferenca: textoDaDiferenca, percentual: "—" };

  // round(|d| * 100 / base), meio para cima, em inteiros.
  const pontos = (absoluto(diferenca) * 200n + base) / (2n * base);
  const percentual = pontos === 0n ? "0%" : comSinal(diferenca, `${pontos}%`);
  return { sentido, diferenca: textoDaDiferenca, percentual };
}
