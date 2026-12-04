import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { lerModo, periodoDoFluxo } from "@/fluxo/fluxo";
import { planilhaPgrERec } from "@/contas-correntes/contas-correntes";
import { lerMovimentosDoPeriodo } from "../../contas-correntes/dados";

/**
 * Os movimentos realizados do período do fluxo de caixa (issue 32), no layout da aba "PGR e REC" da planilha de
 * conciliação da clínica (issue 42): o que foi pago ou recebido, todas as contas correntes.
 */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const hoje = hojeEmSaoPaulo();
  const { mes, aba } = lerSelecao(busca, hoje);
  const periodo = periodoDoFluxo(mes, lerModo(busca));
  const ate = periodo.ate < hoje ? periodo.ate : hoje;
  return baixarPlanilha("ver_contas", `pgr-e-rec-${periodo.de}-a-${ate}-${aba}`, async () => ({
    planilha: planilhaPgrERec(await lerMovimentosDoPeriodo(aba, periodo.de, ate, null)),
    detalhes: { mes, aba, de: periodo.de, ate },
  }));
}
