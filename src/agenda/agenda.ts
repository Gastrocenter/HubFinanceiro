import { ABA_PADRAO, mesDe, primeiro, somarMeses, type Aba, type Busca, type Mes } from "@/dominio/selecao";
import { compararValores, somarValores, negarValor, type ValorExato } from "@/dominio/valor";
import { ehDataIso, periodoDoMes, somarDias, type Periodo } from "@/contas/periodo";
import type { SituacaoDoFiltro } from "@/contas/filtros";
import type { Natureza } from "@/contas/consultar-contas";

/**
 * A agenda financeira (issue 31): a semana em sete colunas ou o mês em calendário, pelas datas de vencimento. Tudo em
 * data de calendário ISO no fuso de São Paulo, com "hoje" por parâmetro. O estado mora no endereço.
 */

export const VISOES = ["semana", "mes"] as const;
export type Visao = (typeof VISOES)[number];
export const TIPOS = ["tudo", "pagar", "receber"] as const;
export type TipoDaAgenda = (typeof TIPOS)[number];

export type EstadoDaAgenda = { visao: Visao; dia: string; tipo: TipoDaAgenda };

const umDe = <T extends string>(opcoes: readonly T[], valor: string | undefined, padrao: T): T =>
  opcoes.includes(valor as T) ? (valor as T) : padrao;

/** Padrão: a semana de hoje, com tudo. Valor inválido cai no padrão, campo a campo. */
export function lerAgenda(busca: Busca, hoje: string): EstadoDaAgenda {
  const dia = primeiro(busca, "dia");
  return {
    visao: umDe(VISOES, primeiro(busca, "visao"), "semana"),
    dia: dia !== undefined && ehDataIso(dia) ? dia : hoje,
    tipo: umDe(TIPOS, primeiro(busca, "tipo"), "tudo"),
  };
}

/** O link da agenda com a mudança, só com o que difere do padrão (a aba como no controle comum). */
export function linkDaAgenda(e: EstadoDaAgenda, mudanca: Partial<EstadoDaAgenda>, aba: Aba, hoje: string): string {
  const n = { ...e, ...mudanca };
  const busca = new URLSearchParams();
  if (n.visao !== "semana") busca.set("visao", n.visao);
  if (n.dia !== hoje) busca.set("dia", n.dia);
  if (n.tipo !== "tudo") busca.set("tipo", n.tipo);
  if (aba !== ABA_PADRAO) busca.set("aba", aba);
  const q = busca.toString();
  return q ? `/agenda?${q}` : "/agenda";
}

/** 0 = segunda … 6 = domingo. */
export const diaDaSemana = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

const segundaDe = (iso: string) => somarDias(iso, -diaDaSemana(iso));

/** A semana (segunda a domingo) ou o calendário do mês (da segunda antes do dia 1 ao domingo depois do último dia). */
export function periodoDaAgenda(visao: Visao, dia: string): Periodo {
  if (visao === "semana") {
    const de = segundaDe(dia);
    return { de, ate: somarDias(de, 6) };
  }
  const mes = periodoDoMes(mesDe(dia));
  return { de: segundaDe(mes.de), ate: somarDias(segundaDe(mes.ate), 6) };
}

/** Os dias do período, um a um. */
export function diasDoPeriodo({ de, ate }: Periodo): string[] {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

/** Anterior e próximo: uma semana, ou o dia 1 do mês vizinho. */
export function navegar(visao: Visao, dia: string, passo: -1 | 1): string {
  if (visao === "semana") return somarDias(dia, 7 * passo);
  return `${somarMeses(mesDe(dia), passo)}-01`;
}

export type ContaDaAgenda = {
  id: number;
  natureza: Natureza;
  vencimento: string;
  /** Fornecedor ou cliente; paciente já vem como "Paciente" (ADR-0005). */
  fornecedor: string | null;
  item: string;
  valor: ValorExato;
  situacao: SituacaoDoFiltro;
};

export type DiaDaAgenda = {
  data: string;
  ehHoje: boolean;
  fimDeSemana: boolean;
  /** No calendário, os dias de fora do mês aparecem apagados. */
  noMes: boolean;
  aReceber: ValorExato;
  aPagar: ValorExato;
  /** A receber menos a pagar, pelo valor das contas do dia (pagas ou não). */
  saldo: ValorExato;
  temAtraso: boolean;
  contas: ContaDaAgenda[];
};

/**
 * Cada dia do período com as suas contas (pelo vencimento) e os totais. O tipo escolhe só a pagar, só a receber ou
 * tudo. No dia, a maior conta vem primeiro.
 */
export function montarDias(
  contas: readonly ContaDaAgenda[],
  periodo: Periodo,
  mes: Mes,
  hoje: string,
  tipo: TipoDaAgenda,
): DiaDaAgenda[] {
  const doTipo = contas.filter((c) => tipo === "tudo" || c.natureza === tipo);
  return diasDoPeriodo(periodo).map((data) => {
    const doDia = doTipo.filter((c) => c.vencimento === data);
    const soma = (n: Natureza) => somarValores(doDia.filter((c) => c.natureza === n).map((c) => c.valor));
    const aReceber = soma("receber");
    const aPagar = soma("pagar");
    return {
      data,
      ehHoje: data === hoje,
      fimDeSemana: diaDaSemana(data) >= 5,
      noMes: mesDe(data) === mes,
      aReceber,
      aPagar,
      saldo: somarValores([aReceber, negarValor(aPagar)]),
      temAtraso: doDia.some((c) => c.situacao === "vencida"),
      contas: [...doDia].sort((a, b) => compararValores(b.valor, a.valor) || a.id - b.id),
    };
  });
}
