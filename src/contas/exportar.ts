import { formatarData } from "@/dominio/formatar-data";
import { valorParaPlanilha, type Planilha } from "@/omie/planilhas";
import type { LinhaDeConta, Natureza } from "./consultar-contas";
import { situacaoDaLinha } from "./visao-do-mes";

const ROTULOS = {
  pagar: { pessoa: "Fornecedor", efetivacao: "Pagamento", efetivado: "Valor pago", efetivada: "Paga" },
  receber: { pessoa: "Cliente", efetivacao: "Recebimento", efetivado: "Valor recebido", efetivada: "Recebida" },
} as const;

/**
 * A tabela filtrada da tela de contas como planilha (issue 30), no formato das planilhas do Omie (`montarCsv`: BOM, `;`,
 * valor "1234,56"). As mesmas linhas, na mesma ordem. Paciente já vem como "Paciente" do banco (ADR-0005).
 */
export function planilhaDeContas(linhas: readonly LinhaDeConta[], natureza: Natureza): Planilha {
  const r = ROTULOS[natureza];
  const situacao = { efetivada: r.efetivada, vencida: "Vencida", aberta: "Em aberto" } as const;
  return {
    colunas: ["Vencimento", "Entrada", r.efetivacao, "Número", r.pessoa, "Categoria", "Item", "Valor", r.efetivado, "Situação"],
    linhas: linhas.map((l) => [
      formatarData(l.data_vencimento),
      formatarData(l.data_inclusao),
      l.data_efetivacao ? formatarData(l.data_efetivacao) : "",
      l.numero,
      l.fornecedor ?? "",
      l.categoria,
      l.item,
      valorParaPlanilha(l.valor),
      valorParaPlanilha(l.efetivado),
      situacao[situacaoDaLinha(l)],
    ]),
  };
}
