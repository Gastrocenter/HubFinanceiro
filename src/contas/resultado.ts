import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import type { Natureza } from "./consultar-contas";

/**
 * Uma linha de `resultado_do_mes` (issue 16): a soma exata, no banco, das contas de uma natureza numa classe do mês.
 * - realizado: paga ou recebida, pela data de efetivação no mês (valor efetivado);
 * - a_vencer: em aberto, com vencimento no mês a partir de hoje (valor da conta);
 * - vencido: em aberto, com vencimento antes de hoje e até o fim do mês (inclui meses anteriores; glossário).
 * `motivo` não nulo = fica fora do destaque (Transferência, Transição de sistema, raiz 0); `abaixoDaLinha` marca os que
 * são resultado, mas não operacional (Investimento, Retirada). Quem decide os dois é o banco.
 */
export type TotalDoResultado = {
  natureza: Natureza;
  classe: "realizado" | "a_vencer" | "vencido";
  motivo: string | null;
  abaixoDaLinha: boolean;
  contas: number;
  total: ValorExato;
};

/** O que ficou fora do destaque, por motivo, para mostrar à parte. */
export type ForaDoResultado = {
  motivo: string;
  /** Investimento e Retirada: não é operacional, mas é resultado (a cascata da issue 18 mostra). */
  abaixoDaLinha: boolean;
  contas: number;
  pago: ValorExato;
  recebido: ValorExato;
  emAberto: ValorExato;
};


export type Resultado = {
  recebido: ValorExato;
  pago: ValorExato;
  /** Recebido − pago no mês. */
  realizado: ValorExato;
  aReceber: ValorExato;
  aPagar: ValorExato;
  /** Realizado + a receber − a pagar até o fim do mês. O vencido não entra. */
  previsto: ValorExato;
  /** Em aberto e já vencido no mês: o risco do mês, à parte. */
  vencidoAReceber: ValorExato;
  vencidoAPagar: ValorExato;
  /** Contas que entram no destaque. */
  contas: number;
  fora: ForaDoResultado[];
};

/**
 * Junta as linhas do banco nos números do destaque. Cada linha já é uma soma exata do banco; aqui só se combinam
 * esses totais (recebido − pago, + a receber − a pagar) com `somarValores`, em BigInt (exceção em CODING_STANDARDS).
 */
export function montarResultado(linhas: readonly TotalDoResultado[]): Resultado {
  const dentro = linhas.filter((l) => l.motivo === null);
  const soma = (natureza: Natureza, classe: TotalDoResultado["classe"]) =>
    somarValores(dentro.filter((l) => l.natureza === natureza && l.classe === classe).map((l) => l.total));

  const recebido = soma("receber", "realizado");
  const pago = soma("pagar", "realizado");
  const aReceber = soma("receber", "a_vencer");
  const aPagar = soma("pagar", "a_vencer");
  const realizado = somarValores([recebido, negarValor(pago)]);

  const motivos = [...new Set(linhas.flatMap((l) => (l.motivo === null ? [] : [l.motivo])))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const fora = motivos.map((motivo) => {
    const doMotivo = linhas.filter((l) => l.motivo === motivo);
    const de = (pred: (l: TotalDoResultado) => boolean) => somarValores(doMotivo.filter(pred).map((l) => l.total));
    return {
      motivo,
      abaixoDaLinha: doMotivo.some((l) => l.abaixoDaLinha),
      contas: doMotivo.reduce((n, l) => n + l.contas, 0),
      pago: de((l) => l.natureza === "pagar" && l.classe === "realizado"),
      recebido: de((l) => l.natureza === "receber" && l.classe === "realizado"),
      emAberto: de((l) => l.classe !== "realizado"),
    };
  });

  return {
    recebido,
    pago,
    realizado,
    aReceber,
    aPagar,
    previsto: somarValores([realizado, aReceber, negarValor(aPagar)]),
    vencidoAReceber: soma("receber", "vencido"),
    vencidoAPagar: soma("pagar", "vencido"),
    contas: dentro.reduce((n, l) => n + l.contas, 0),
    fora,
  };
}
