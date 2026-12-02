import { decidirAcesso } from "@/dominio/acesso";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { registrarAuditoria } from "@/lib/auditoria";
import { carregarSessao } from "@/lib/sessao";
import { PLANILHAS_DO_OMIE, montarCsv } from "@/omie/planilhas";
import { lerPlanilha, periodoDasPlanilhas } from "../dados";

/**
 * Download de uma planilha da seção "Preparar Omie" (issue 23). Só admin; cada download vai para a auditoria. A rota
 * confere o acesso de novo, porque um link pode ser aberto direto.
 */
export async function GET(_pedido: Request, { params }: { params: Promise<{ planilha: string }> }) {
  const sessao = await carregarSessao();
  const decisao = decidirAcesso(sessao, "preparar_omie");
  if (decisao.tipo === "redirecionar") return new Response("Faça login para baixar.", { status: 401 });
  if (decisao.tipo === "negado" || !sessao) return new Response("Sem permissão para preparar o Omie.", { status: 403 });

  const { planilha } = await params;
  const item = PLANILHAS_DO_OMIE.find((p) => p.tipo === planilha);
  if (!item) return new Response("Planilha inexistente.", { status: 404 });

  const hoje = hojeEmSaoPaulo();
  const conteudo = await lerPlanilha(item.tipo, hoje);
  const { de, ate } = periodoDasPlanilhas(hoje);
  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "planilha_omie_baixada",
    entidade: "planilha_omie",
    entidadeId: item.tipo,
    detalhes: { linhas: conteudo.linhas.length, de, ate },
  });

  return new Response(montarCsv(conteudo), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="omie-${item.tipo}-${hoje}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
