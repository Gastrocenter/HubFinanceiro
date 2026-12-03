import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { lerOrdemDosConvenios, ordenarConvenios, planilhaDeConvenios } from "@/convenios/convenios";
import { lerConvenios } from "../dados";

/** "Exportar" da lista de convênios (issue 36): o mês, a aba e a ordem do endereço. */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const { coluna, direcao } = lerOrdemDosConvenios(busca);
  return baixarPlanilha("ver_receita", `convenios-${mes}-${aba}`, async () => ({
    planilha: planilhaDeConvenios(ordenarConvenios(await lerConvenios(mes, aba), coluna, direcao)),
    detalhes: { mes, aba },
  }));
}
