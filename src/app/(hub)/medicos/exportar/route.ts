import { temPermissao } from "@/dominio/permissoes";
import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { carregarSessao } from "@/lib/sessao";
import { lerOrdem, lerPeriodo, mesesDoPeriodo, ordenarRanking, planilhaDoRanking } from "@/medicos/ranking";
import { lerRanking } from "../dados";

/** "Exportar" do ranking de médicos (issue 35): o período, a aba e a ordem do endereço. O repasse só para quem vê. */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const periodo = lerPeriodo(busca);
  const { coluna, direcao } = lerOrdem(busca);
  return baixarPlanilha("ver_receita", `medicos-${mes}-${periodo}-${aba}`, async () => {
    const sessao = await carregarSessao();
    const verRepasse = sessao !== null && temPermissao(sessao.perfis, "ver_repasse");
    const ranking = await lerRanking(mesesDoPeriodo(mes, periodo), aba, verRepasse);
    const planilha = planilhaDoRanking({ ...ranking, medicos: ordenarRanking(ranking.medicos, coluna, direcao) });
    if (!verRepasse) planilha.colunas = planilha.colunas.filter((c) => c !== "Repasse");
    if (!verRepasse) planilha.linhas = planilha.linhas.map((l) => l.slice(0, -1));
    return { planilha, detalhes: { mes, aba, periodo } };
  });
}
