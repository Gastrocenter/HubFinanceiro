import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { planilhaDosRepasses } from "@/repasses/situacao";
import { lerRepassePorProfissional } from "../dados";

/** "Exportar" da tela de repasses (issues 37 e 44): a tabela por profissional do mês e da aba, a mesma da tela. */
export async function GET(pedido: Request) {
  const { mes, aba } = lerSelecao(new URL(pedido.url).searchParams, hojeEmSaoPaulo());
  return baixarPlanilha("ver_repasse", `repasses-${mes}-${aba}`, async () => ({
    planilha: planilhaDosRepasses(await lerRepassePorProfissional(mes, aba)),
    detalhes: { mes, aba },
  }));
}
