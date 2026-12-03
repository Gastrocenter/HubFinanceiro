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

export function planilhaDeMovimentos(conta: string, linhas: readonly MovimentoDaConta[]): Planilha {
  return {
    colunas: ["Conta", "Data", "Tipo", "Número", "Categoria", "Fornecedor ou cliente", "Forma de pagamento", "Valor", "No resultado"],
    linhas: linhas.map((m) => [
      conta,
      formatarData(m.data_efetivacao),
      m.natureza === "receber" ? "Entrada" : "Saída",
      m.numero,
      m.categoria,
      m.fornecedor ?? "",
      m.forma_efetivacao ?? "",
      valorParaPlanilha(m.natureza === "receber" ? m.valor : negarValor(m.valor)),
      m.fora ? "Não (transferência ou caixa)" : m.abaixo_da_linha ? "Abaixo da linha" : "Sim",
    ]),
  };
}
