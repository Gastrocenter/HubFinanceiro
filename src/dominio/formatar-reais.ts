import type { ValorExato } from "./valor";

/** Arredonda um valor exato para centavos, meio para cima (D-D). Único lugar com essa regra. */
export function arredondarParaCentavos(valor: ValorExato): bigint {
  const negativo = valor.startsWith("-");
  const [inteiro, fracao = ""] = valor.replace("-", "").split(".");
  const centavos = BigInt(inteiro) * 100n + BigInt((fracao + "00").slice(0, 2));
  const arredonda = (fracao[2] ?? "0") >= "5" ? 1n : 0n;
  const total = centavos + arredonda;
  return negativo ? -total : total;
}

/**
 * Centavos como `number`, SÓ para geometria de gráfico (altura, largura, faixa): nunca conta nem texto. É o único lugar
 * da exceção ao `Number` sobre dinheiro (CODING_STANDARDS).
 */
export function centavosParaDesenho(valor: ValorExato): number {
  return Number(arredondarParaCentavos(valor));
}

/** "566865.90" → "R$ 566.865,90". Sem ponto flutuante em nenhum passo. */
export function formatarReais(valor: ValorExato | null): string {
  if (valor === null) return "—";
  return formatarCentavos(arredondarParaCentavos(valor));
}

/**
 * O valor curto para caber num centro de rosca: "236517.52" → "R$ 236,5 mil". Usa bigint, sem ponto flutuante, e
 * arredonda em uma casa (meio para cima). Abaixo de mil, sai o formato normal. O valor exato fica no título e na leitura
 * para leitor de tela.
 */
export function formatarReaisCompacto(valor: ValorExato | null): string {
  if (valor === null) return "—";
  const centavos = arredondarParaCentavos(valor);
  const sinal = centavos < 0n ? "-" : "";
  const absoluto = centavos < 0n ? -centavos : centavos;
  if (absoluto < 100_000n) return formatarReais(valor);
  // 0,1 mil = R$ 100 = 10.000 centavos; 0,1 milhão = R$ 100 mil = 10.000.000 centavos.
  const mil = (absoluto + 5_000n) / 10_000n;
  // Perto de R$ 1 milhão o arredondamento para uma casa passa de 999,9 mil para 1 mi.
  if (mil >= 10_000n) {
    const decimos = (absoluto + 5_000_000n) / 10_000_000n;
    const [inteiro, decimal] = [decimos / 10n, decimos % 10n];
    return `${sinal}R$ ${inteiro}${decimal === 0n ? "" : `,${decimal}`} mi`;
  }
  const [inteiro, decimal] = [mil / 10n, mil % 10n];
  return `${sinal}R$ ${inteiro}${decimal === 0n ? "" : `,${decimal}`} mil`;
}

/** Centavos inteiros (bigint ou texto, como o banco devolve) → "R$ 176,49". Não arredonda: já são centavos. */
export function formatarCentavos(centavos: bigint | string): string {
  const total = BigInt(centavos);
  const negativo = total < 0n;
  const absoluto = negativo ? -total : total;
  const reais = (absoluto / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = (absoluto % 100n).toString().padStart(2, "0");
  return `${negativo ? "-" : ""}R$ ${reais},${resto}`;
}
