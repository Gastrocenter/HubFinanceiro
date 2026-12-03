import { mesDe, primeiro, somarMeses, type Busca, type Mes } from "@/dominio/selecao";
import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import { diasDoPeriodo } from "@/agenda/agenda";
import { periodoDoMes, type Periodo } from "@/contas/periodo";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";

/**
 * Fluxo de caixa (issue 32): realizado pela data de efetivação, projetado pelo vencimento (de hoje em diante) e o
 * vencido em aberto à parte. As somas vêm de `fluxo_de_caixa`, que já tira o que fica fora do resultado. O acumulado
 * começa em zero no início do período: o Hub não sabe o saldo do banco.
 */

export const MODOS = ["diario", "mensal"] as const;
export type ModoDoFluxo = (typeof MODOS)[number];
export const ROTULO_DO_MODO: Record<ModoDoFluxo, string> = { diario: "Diário", mensal: "Mensal" };

export const lerModo = (busca: Busca): ModoDoFluxo => (primeiro(busca, "modo") === "mensal" ? "mensal" : "diario");

/** Diário: os dias do mês. Mensal: 12 meses até o escolhido, mais 3 à frente. */
export function periodoDoFluxo(mes: Mes, modo: ModoDoFluxo): Periodo {
  if (modo === "diario") return periodoDoMes(mes);
  return { de: periodoDoMes(somarMeses(mes, -11)).de, ate: periodoDoMes(somarMeses(mes, 3)).ate };
}

/** Linha de `fluxo_de_caixa`. */
export type LinhaDoFluxo = {
  classe: "realizado" | "projetado" | "vencido";
  dia: string | null;
  natureza: "pagar" | "receber";
  abaixo_da_linha: boolean;
  contas: number;
  total: ValorExato;
};

export type EntradasESaidas = { entradas: ValorExato; saidas: ValorExato; resultado: ValorExato };

export type PontoDoFluxo = {
  /** "2026-11-05" no diário, "2026-11" no mensal. */
  chave: string;
  realizado: EntradasESaidas;
  projetado: EntradasESaidas;
  /** Realizado + projetado. */
  resultado: ValorExato;
  /** Soma dos resultados desde o início do período (começa em zero). */
  acumulado: ValorExato;
};

export type Fluxo = {
  pontos: PontoDoFluxo[];
  realizado: EntradasESaidas;
  projetado: EntradasESaidas;
  /** Em aberto com vencimento antes de hoje, de qualquer data. Não entra em nenhum dia. */
  vencido: EntradasESaidas & { contas: number };
  /** Investimento e retirada (abaixo da linha), realizado e projetado do período. Fora do acumulado. */
  abaixoDaLinha: EntradasESaidas;
};

const es = (entradas: ValorExato[], saidas: ValorExato[]): EntradasESaidas => {
  const e = somarValores(entradas);
  const s = somarValores(saidas);
  return { entradas: e, saidas: s, resultado: somarValores([e, negarValor(s)]) };
};

const doLado = (linhas: readonly LinhaDoFluxo[], natureza: "pagar" | "receber") =>
  linhas.filter((l) => l.natureza === natureza).map((l) => l.total);

const somar = (linhas: readonly LinhaDoFluxo[]) => es(doLado(linhas, "receber"), doLado(linhas, "pagar"));

export function montarFluxo(linhas: readonly LinhaDoFluxo[], modo: ModoDoFluxo, periodo: Periodo): Fluxo {
  const naLinha = linhas.filter((l) => !l.abaixo_da_linha && l.classe !== "vencido");
  const chaveDe = (dia: string) => (modo === "diario" ? dia : mesDe(dia));
  const chaves = [...new Set(diasDoPeriodo(periodo).map(chaveDe))];
  let acumulado: ValorExato = "0";
  const pontos = chaves.map((chave) => {
    const doPonto = naLinha.filter((l) => l.dia !== null && chaveDe(l.dia) === chave);
    const realizado = somar(doPonto.filter((l) => l.classe === "realizado"));
    const projetado = somar(doPonto.filter((l) => l.classe === "projetado"));
    const resultado = somarValores([realizado.resultado, projetado.resultado]);
    acumulado = somarValores([acumulado, resultado]);
    return { chave, realizado, projetado, resultado, acumulado };
  });
  const vencidas = linhas.filter((l) => l.classe === "vencido");
  return {
    pontos,
    realizado: somar(naLinha.filter((l) => l.classe === "realizado")),
    projetado: somar(naLinha.filter((l) => l.classe === "projetado")),
    vencido: { ...somar(vencidas), contas: vencidas.reduce((s, l) => s + l.contas, 0) },
    abaixoDaLinha: somar(linhas.filter((l) => l.abaixo_da_linha && l.classe !== "vencido")),
  };
}

export const rotuloDoPonto = (chave: string, modo: ModoDoFluxo) => (modo === "diario" ? formatarData(chave) : rotuloDoMes(chave));

/** A tabela do fluxo como planilha (`montarCsv`). */
export function planilhaDoFluxo(f: Fluxo, modo: ModoDoFluxo): Planilha {
  return {
    colunas: [modo === "diario" ? "Dia" : "Mês", "Entradas realizadas", "Saídas realizadas", "Entradas projetadas", "Saídas projetadas", "Resultado", "Acumulado"],
    linhas: f.pontos.map((p) => [
      rotuloDoPonto(p.chave, modo),
      valorParaPlanilha(p.realizado.entradas),
      valorParaPlanilha(p.realizado.saidas),
      valorParaPlanilha(p.projetado.entradas),
      valorParaPlanilha(p.projetado.saidas),
      valorParaPlanilha(p.resultado),
      valorParaPlanilha(p.acumulado),
    ]),
  };
}
