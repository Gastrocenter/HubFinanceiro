import { hojeEmSaoPaulo, lerSelecao, primeiro } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { planilhaDoDemonstrativo } from "@/repasses/extrato";
import { lerDemonstrativo } from "../dados";

/**
 * O demonstrativo de um profissional no mês (issue 37), em CSV e sem paciente: pelo cadastro (`?profissional=`) ou pelo
 * nome de origem de quem não tem de-para (`?nome=`).
 */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const id = Number.parseInt(primeiro(busca, "profissional") ?? "", 10);
  const profissionalId = Number.isSafeInteger(id) && id > 0 ? id : null;
  const nome = profissionalId === null ? (primeiro(busca, "nome")?.trim() ?? "") : null;
  if (profissionalId === null && !nome) return new Response("Informe o profissional.", { status: 400 });
  const arquivo = `demonstrativo-${mes}-${profissionalId ?? "sem-de-para"}`;
  return baixarPlanilha("ver_repasse", arquivo, async () => ({
    planilha: planilhaDoDemonstrativo(await lerDemonstrativo(mes, aba, profissionalId, nome), mes),
    detalhes: { mes, aba, profissionalId, nome },
  }));
}
