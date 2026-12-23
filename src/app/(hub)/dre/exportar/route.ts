import { ROTULO_DA_ABA, hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { lerRegime, mesesDoDre, planilhaDoDre } from "@/dre/dre";
import { lerDre } from "../dados";

/** "Exportar" do DRE gerencial (issue 33), no layout da aba DRE da planilha da clínica. */
export async function GET(pedido: Request) {
  const endereco = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(endereco, hojeEmSaoPaulo());
  const regime = lerRegime(endereco.get("regime") ?? undefined);
  const meses = mesesDoDre(mes);
  const sufixo = regime === "caixa" ? "" : "-competencia";
  const titulo = `GASTROCENTER ${ROTULO_DA_ABA[aba].toUpperCase()}${regime === "caixa" ? "" : " · COMPETÊNCIA"}`;
  return baixarPlanilha("ver_contas", `dre-${meses[0]}-a-${meses.at(-1)}-${aba}${sufixo}`, async () => ({
    planilha: planilhaDoDre(await lerDre(aba, meses, regime), titulo),
    detalhes: { mes, aba, regime },
  }));
}
