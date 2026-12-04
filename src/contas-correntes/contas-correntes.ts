import { negarValor, somarValores, type ValorExato } from "@/dominio/valor";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import { formatarData } from "@/dominio/formatar-data";

/**
 * Contas correntes (issue 40): o movimento do mês em cada conta do ProDoctor (bancos e caixas), sem saldo, que vem do
 * banco e entra com o Omie. Transferência e abertura/fechamento de caixa são movimento, mas ficam fora do resultado;
 * investimento e retirada ficam abaixo da linha.
 */

/** Linha de `movimento_por_conta_corrente`. */
export type LinhaDoMovimento = {
  conta: string;
  natureza: "pagar" | "receber";
  fora: boolean;
  abaixo_da_linha: boolean;
  contas: number;
  total: ValorExato;
};

export type TipoDeConta = "banco" | "caixa" | "investimento" | "sem_conta";
export const ROTULO_DO_TIPO: Record<TipoDeConta, string> = { banco: "Banco", caixa: "Caixa", investimento: "Investimento", sem_conta: "Sem conta" };

/** "Conta Caixa (Matriz)" é caixa; "Caixa Econômica Federal" é banco. */
export function tipoDaConta(nome: string): TipoDeConta {
  if (nome === "Sem conta") return "sem_conta";
  if (/^conta caixa\b/i.test(nome)) return "caixa";
  if (/invest/i.test(nome)) return "investimento";
  return "banco";
}

export type CartaoDaConta = {
  conta: string;
  tipo: TipoDeConta;
  /** Tudo o que entrou e saiu, transferência inclusive. */
  entradas: ValorExato;
  saidas: ValorExato;
  /** Entradas menos saídas do que entra no resultado (sem transferência, caixa, investimento e retirada). */
  noResultado: ValorExato;
  /** O movimento que não entra no resultado: transferência e abertura/fechamento de caixa. */
  transferencias: ValorExato;
  contas: number;
};

const somaDe = (linhas: readonly LinhaDoMovimento[], natureza: "pagar" | "receber") =>
  somarValores(linhas.filter((l) => l.natureza === natureza).map((l) => l.total));

export function montarCartoes(linhas: readonly LinhaDoMovimento[]): CartaoDaConta[] {
  const contas = [...new Set(linhas.map((l) => l.conta))];
  return contas
    .map((conta) => {
      const daConta = linhas.filter((l) => l.conta === conta);
      const noResultado = daConta.filter((l) => !l.fora && !l.abaixo_da_linha);
      return {
        conta,
        tipo: tipoDaConta(conta),
        entradas: somaDe(daConta, "receber"),
        saidas: somaDe(daConta, "pagar"),
        noResultado: somarValores([somaDe(noResultado, "receber"), negarValor(somaDe(noResultado, "pagar"))]),
        transferencias: somarValores(daConta.filter((l) => l.fora).map((l) => l.total)),
        contas: daConta.reduce((s, l) => s + l.contas, 0),
      };
    })
    .sort((a, b) => (a.tipo === "sem_conta" ? 1 : 0) - (b.tipo === "sem_conta" ? 1 : 0) || b.contas - a.contas || a.conta.localeCompare(b.conta, "pt-BR"));
}

/** Linha de `movimentos_da_conta_corrente`. */
export type MovimentoDaConta = {
  id: number;
  data_efetivacao: string;
  natureza: "pagar" | "receber";
  numero: string;
  categoria: string;
  fornecedor: string | null;
  forma_efetivacao: string | null;
  valor: ValorExato;
  fora: boolean;
  abaixo_da_linha: boolean;
  data_vencimento: string | null;
};

/** Linha de `movimentos_do_periodo` (issue 42). */
export type MovimentoDoPeriodo = {
  id: number;
  data_vencimento: string | null;
  data_efetivacao: string;
  natureza: "pagar" | "receber";
  valor: ValorExato;
  conta: string;
  item: string;
  unidade: string;
  /** O grupo do DRE (a coluna CUSTEIO da planilha), ou o motivo de ficar fora do resultado. */
  grupo: string;
  fora: boolean;
};

const UNIDADE: Record<string, string> = { stella: "Stella Central", sabin: "Albert Sabin", caixa: "Caixa" };

/** "2026-10-05" → "10": o mês como a planilha guarda (Mês Caixa, Mês Vcto). */
const mesDaData = (iso: string | null) => (iso ? String(Number(iso.slice(5, 7))) : "");

/**
 * Os movimentos no layout da aba "PGR e REC" da planilha de conciliação da clínica (issue 42): vencimento, quitação,
 * valor pago ou recebido, conta, plano de contas, unidade, mês do caixa e do vencimento, grupo e ano. Sem OBS1 e sem
 * fornecedor: o histórico pode ter nome de paciente (ADR-0005).
 */
export function planilhaPgrERec(linhas: readonly MovimentoDoPeriodo[]): Planilha {
  return {
    colunas: ["Vencimento", "Quitacao", "Valor PAGO", "Valor RECEBIDO", "Conta", "Plano de Contas", "Unidade Executante", "Mês Caixa", "Mês Vcto", "CUSTEIO", "ANO"],
    linhas: linhas.map((m) => [
      m.data_vencimento ? formatarData(m.data_vencimento) : "",
      formatarData(m.data_efetivacao),
      m.natureza === "pagar" ? valorParaPlanilha(m.valor) : "",
      m.natureza === "receber" ? valorParaPlanilha(m.valor) : "",
      m.conta.toUpperCase(),
      m.item.toUpperCase(),
      UNIDADE[m.unidade] ?? m.unidade,
      mesDaData(m.data_efetivacao),
      mesDaData(m.data_vencimento),
      m.grupo.toUpperCase(),
      m.data_efetivacao.slice(0, 4),
    ]),
  };
}
