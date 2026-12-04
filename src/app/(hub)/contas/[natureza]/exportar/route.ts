import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { filtrosParaBusca, lerFiltros } from "@/contas/filtros";
import { lerDetalhesDasContas, lerLinhas } from "@/contas/consultar-contas";
import { planilhaDeContas } from "@/contas/exportar";

/**
 * "Exportar" da tela de contas (issue 30): as linhas da tabela com os filtros do endereço, na mesma ordem, no layout do
 * relatório do ProDoctor (issue 42).
 */
export async function GET(pedido: Request, { params }: { params: Promise<{ natureza: string }> }) {
  const { natureza } = await params;
  if (natureza !== "pagar" && natureza !== "receber") return new Response("Tela inexistente.", { status: 404 });
  const hoje = hojeEmSaoPaulo();
  const filtros = lerFiltros(new URL(pedido.url).searchParams, hoje);
  return baixarPlanilha("ver_contas", `contas-a-${natureza}-${filtros.de}-a-${filtros.ate}`, async () => {
    const db = criarClienteAdmin();
    const linhas = await lerLinhas(db, natureza, filtros);
    return {
      planilha: planilhaDeContas(linhas, natureza, await lerDetalhesDasContas(db, linhas.map((l) => l.id))),
      detalhes: { natureza, filtros: filtrosParaBusca(filtros, hoje) },
    };
  });
}
