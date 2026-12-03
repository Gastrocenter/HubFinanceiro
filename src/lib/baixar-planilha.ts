import "server-only";
import { decidirAcesso } from "@/dominio/acesso";
import type { Acao } from "@/dominio/permissoes";
import { registrarAuditoria } from "@/lib/auditoria";
import { carregarSessao } from "@/lib/sessao";
import { montarCsv, type Planilha } from "@/omie/planilhas";

/**
 * O "Exportar" das telas (issues 30 e 38): confere o acesso de novo (o link pode ser aberto direto), monta a planilha,
 * grava o download na auditoria e devolve o CSV no formato das planilhas do Omie.
 */
export async function baixarPlanilha(
  acao: Acao,
  arquivo: string,
  montar: () => Promise<{ planilha: Planilha; detalhes: Record<string, unknown> }>,
): Promise<Response> {
  const sessao = await carregarSessao();
  const decisao = decidirAcesso(sessao, acao);
  if (decisao.tipo === "redirecionar") return new Response("Faça login para baixar.", { status: 401 });
  if (decisao.tipo === "negado" || !sessao) return new Response("Sem permissão para baixar esta planilha.", { status: 403 });

  const { planilha, detalhes } = await montar();
  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "planilha_exportada",
    entidade: "planilha",
    entidadeId: arquivo,
    detalhes: { ...detalhes, linhas: planilha.linhas.length },
  });
  return new Response(montarCsv(planilha), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${arquivo}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
