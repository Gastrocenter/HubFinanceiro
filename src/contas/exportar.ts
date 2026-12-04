import { formatarData } from "@/dominio/formatar-data";
import { negarValor } from "@/dominio/valor";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import type { LinhaDeConta, Natureza } from "./consultar-contas";
import { situacaoDaLinha } from "./visao-do-mes";

/**
 * A tabela filtrada da tela de contas (issues 30 e 34) no layout do relatório "Agrupado por grupo com data de
 * vencimento" do ProDoctor, que a equipe já usa (issue 42). As mesmas linhas, na mesma ordem da tela.
 * Sem paciente (ADR-0005): o histórico sai vazio, porque traz nome de paciente nas taxas de cartão, e o fornecedor de
 * tipo Paciente já chega do banco como "Paciente".
 */
export const COLUNAS_DO_PRODOCTOR = [
  "codigo_localprodoctor", "localprodoctor", "tipo_de_contas", "grupo_receitas_despesas", "data_vencimento", "historico",
  "fornecedor_credor", "forma_de_efetivacao", "cheque", "banco", "valor", "numerodocumento",
] as const;

/** O que a tabela não traz e o relatório do ProDoctor tem, lido da conta pelo id. */
export type DetalheDaConta = {
  codigoLocal: string;
  /** Nome do local no ProDoctor ("GASTROCENTER - CENTRO MÉDICO STELLA CENTRAL"). */
  local: string;
  /** O item com o sufixo da unidade, como o ProDoctor mostra ("Assiduidade (SABIN)"). */
  grupo: string;
  forma: string;
  conta: string;
  documento: string;
};

const TIPO = {
  pagar: { aberta: "CONTAS A PAGAR", efetivada: "CONTAS PAGAS" },
  receber: { aberta: "CONTAS A RECEBER", efetivada: "CONTAS RECEBIDAS" },
} as const;

export function planilhaDeContas(
  linhas: readonly LinhaDeConta[],
  natureza: Natureza,
  detalhes: ReadonlyMap<number, DetalheDaConta> = new Map(),
): Planilha {
  return {
    colunas: [...COLUNAS_DO_PRODOCTOR],
    linhas: linhas.map((l) => {
      const d = detalhes.get(l.id);
      const efetivada = situacaoDaLinha(l) === "efetivada";
      // Pago ou recebido: o valor efetivado; em aberto: o valor da conta. A pagar sai negativo, como no ProDoctor.
      const valor = efetivada ? l.efetivado : l.valor;
      return [
        d?.codigoLocal ?? l.codigo_local,
        d?.local ?? "",
        TIPO[natureza][efetivada ? "efetivada" : "aberta"],
        d?.grupo || l.item,
        formatarData(l.data_vencimento),
        "",
        l.fornecedor ?? "",
        d?.forma ?? "",
        "",
        d?.conta ?? "",
        valorParaPlanilha(natureza === "pagar" ? negarValor(valor) : valor),
        d?.documento ?? "",
      ];
    }),
  };
}
