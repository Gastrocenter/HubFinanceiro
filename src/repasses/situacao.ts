import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { somarValores } from "@/dominio/valor";
import { centavosParaPlanilha, valorParaPlanilha, type Planilha } from "@/omie/planilhas";

/**
 * Situação dos títulos de repasse (issue 37), pela conta a pagar ligada ao lote (`num_repasse`). A conta é somada por
 * lote, porque uma conta pode pagar o lote inteiro: lote com todas as contas pagas → título pago; com alguma conta em
 * aberto → a pagar; sem conta → sem conta. Cada título entra numa situação só, então pago + a pagar + sem conta = devido.
 */

export type SituacaoDoRepasse = "pago" | "a_pagar" | "sem_conta";

export const ROTULO_DA_SITUACAO: Record<SituacaoDoRepasse, string> = { pago: "Pago", a_pagar: "A pagar", sem_conta: "Sem conta" };

/** Linha 'titulo' de `resumo_repasses`. */
export type TituloDeRepasse = {
  numero_repasse: string | null;
  data_repasse: string | null;
  profissional_id: number | null;
  nome: string;
  linhas: number;
  total_centavos: string;
};

/** Linha de `contas_dos_lotes`. */
export type ContasDoLote = { num_repasse: string; contas: number; pagas: number; ultima_efetivacao: string | null };

export function situacaoDoLote(lote: ContasDoLote | undefined): SituacaoDoRepasse {
  if (!lote || lote.contas === 0) return "sem_conta";
  return lote.pagas === lote.contas ? "pago" : "a_pagar";
}

export type TituloComSituacao = TituloDeRepasse & { situacao: SituacaoDoRepasse; pagoEm: string | null };

export function comSituacao(titulos: readonly TituloDeRepasse[], lotes: readonly ContasDoLote[]): TituloComSituacao[] {
  const porLote = new Map(lotes.map((l) => [l.num_repasse, l]));
  return titulos.map((t) => {
    const lote = t.numero_repasse ? porLote.get(t.numero_repasse.trim()) : undefined;
    const situacao = situacaoDoLote(lote);
    return { ...t, situacao, pagoEm: situacao === "pago" ? (lote?.ultima_efetivacao ?? null) : null };
  });
}

export type TotaisPorSituacao = Record<SituacaoDoRepasse | "devido", bigint>;

export function totaisPorSituacao(titulos: readonly TituloComSituacao[]): TotaisPorSituacao {
  const t: TotaisPorSituacao = { devido: 0n, pago: 0n, a_pagar: 0n, sem_conta: 0n };
  for (const x of titulos) {
    const c = BigInt(x.total_centavos);
    t.devido += c;
    t[x.situacao] += c;
  }
  return t;
}

/** A situação de um profissional no mês: a dos títulos dele, ou "parcial" quando estão em situações diferentes. */
export function situacaoDoProfissional(titulos: readonly TituloComSituacao[]): SituacaoDoRepasse | "parcial" | null {
  const s = new Set(titulos.map((t) => t.situacao));
  if (s.size === 0) return null;
  return s.size === 1 ? [...s][0] : "parcial";
}

/** Linha de `demonstrativo_de_repasse`. */
export type LinhaDoDemonstrativo = {
  numero_repasse: string;
  data_repasse: string | null;
  data: string | null;
  procedimento: string;
  convenio: string;
  funcao: string | null;
  base_bruta: string;
  imposto: string;
  valor_repassado: string;
};

/**
 * O demonstrativo de um profissional no mês, sem paciente. Cada lote fecha com o seu total arredondado uma vez (como o
 * título), e a última linha é a soma dos títulos: o mesmo valor da linha dele na tela.
 */
export function planilhaDoDemonstrativo(linhas: readonly LinhaDoDemonstrativo[]): Planilha {
  const colunas = ["Lote", "Data do repasse", "Data do atendimento", "Procedimento", "Convênio", "Função", "Base bruta", "Imposto", "Repassado"];
  const saida: string[][] = [];
  let total = 0n;
  const porLote = new Map<string, LinhaDoDemonstrativo[]>();
  for (const l of linhas) porLote.set(l.numero_repasse, [...(porLote.get(l.numero_repasse) ?? []), l]);
  for (const [lote, doLote] of porLote) {
    for (const l of doLote) {
      saida.push([
        lote,
        formatarData(l.data_repasse),
        formatarData(l.data),
        l.procedimento,
        l.convenio,
        l.funcao ?? "",
        valorParaPlanilha(l.base_bruta),
        valorParaPlanilha(l.imposto),
        valorParaPlanilha(l.valor_repassado),
      ]);
    }
    const doTitulo = arredondarParaCentavos(somarValores(doLote.map((l) => l.valor_repassado)));
    total += doTitulo;
    saida.push([`Total do lote ${lote}`, "", "", "", "", "", "", "", centavosParaPlanilha(doTitulo)]);
  }
  saida.push(["Total", "", "", "", "", "", "", "", centavosParaPlanilha(total)]);
  return { colunas, linhas: saida };
}

export type RepasseDoProfissionalNoMes = {
  nome: string;
  titulos: number;
  linhas: number;
  total_centavos: string;
  situacao: SituacaoDoRepasse | "parcial" | null;
};

export function planilhaDosRepasses(linhas: readonly RepasseDoProfissionalNoMes[]): Planilha {
  return {
    colunas: ["Profissional", "Títulos", "Procedimentos", "Devido", "Situação"],
    linhas: linhas.map((l) => [
      l.nome,
      String(l.titulos),
      String(l.linhas),
      centavosParaPlanilha(l.total_centavos),
      l.situacao === null ? "" : l.situacao === "parcial" ? "Parcial" : ROTULO_DA_SITUACAO[l.situacao],
    ]),
  };
}
