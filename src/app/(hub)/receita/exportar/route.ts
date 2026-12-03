import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { lerLista, planilhaDeProcedimentos, type LinhaDeProcedimento } from "@/receita/lista-de-procedimentos";

/** "Exportar" da lista de procedimentos (issue 38): o mês, a aba e o filtro de glosa do endereço, todas as páginas. */
export async function GET(pedido: Request) {
  const busca = new URL(pedido.url).searchParams;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const { filtro } = lerLista(busca);
  return baixarPlanilha("ver_receita", `procedimentos-${mes}-${aba}${filtro === "todos" ? "" : `-${filtro}`}`, async () => {
    const db = criarClienteAdmin();
    const linhas = await lerTudo<LinhaDeProcedimento>(
      (de, ate) => db.rpc("listar_procedimentos", { p_mes: mes, p_aba: aba, p_filtro: filtro }).range(de, ate),
      `procedimentos de ${mes}`,
    );
    return { planilha: planilhaDeProcedimentos(linhas), detalhes: { mes, aba, filtro } };
  });
}
