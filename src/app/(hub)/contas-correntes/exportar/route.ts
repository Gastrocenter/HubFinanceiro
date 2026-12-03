import { hojeEmSaoPaulo, lerSelecao, primeiro } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { periodoDoMes } from "@/contas/periodo";
import { planilhaDeMovimentos } from "@/contas-correntes/contas-correntes";
import { lerMovimentosDaConta } from "../dados";

/** "Exportar" dos movimentos de uma conta corrente no mês e na aba (issue 40). */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const conta = primeiro(busca, "conta")?.trim();
  if (!conta) return new Response("Informe a conta.", { status: 400 });
  const { de, ate } = periodoDoMes(mes);
  return baixarPlanilha("ver_contas", `movimentos-${mes}-${conta.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-")}`, async () => ({
    planilha: planilhaDeMovimentos(conta, await lerMovimentosDaConta(aba, de, ate, conta)),
    detalhes: { mes, aba, conta },
  }));
}
