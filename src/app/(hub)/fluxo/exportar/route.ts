import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { lerModo, montarFluxo, periodoDoFluxo, planilhaDoFluxo } from "@/fluxo/fluxo";
import { lerFluxo } from "../dados";

/** "Exportar" do fluxo de caixa (issue 32): a tabela do período, no modo e na aba do endereço. */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const hoje = hojeEmSaoPaulo();
  const { mes, aba } = lerSelecao(busca, hoje);
  const modo = lerModo(busca);
  const periodo = periodoDoFluxo(mes, modo);
  return baixarPlanilha("ver_contas", `fluxo-${modo}-${mes}-${aba}`, async () => ({
    planilha: planilhaDoFluxo(montarFluxo(await lerFluxo(aba, periodo.de, periodo.ate, hoje), modo, periodo), modo),
    detalhes: { mes, aba, modo },
  }));
}
