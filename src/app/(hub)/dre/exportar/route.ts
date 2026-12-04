import { ROTULO_DA_ABA, hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { mesesDoDre, planilhaDoDre } from "@/dre/dre";
import { lerDre } from "../dados";

/** "Exportar" do DRE gerencial (issue 33), no layout da aba DRE da planilha da clínica. */
export async function GET(pedido: Request) {
  const { mes, aba } = lerSelecao(new URL(pedido.url).searchParams, hojeEmSaoPaulo());
  const meses = mesesDoDre(mes);
  return baixarPlanilha("ver_contas", `dre-${meses[0]}-a-${meses.at(-1)}-${aba}`, async () => ({
    planilha: planilhaDoDre(await lerDre(aba, meses), `GASTROCENTER ${ROTULO_DA_ABA[aba].toUpperCase()}`),
    detalhes: { mes, aba },
  }));
}
