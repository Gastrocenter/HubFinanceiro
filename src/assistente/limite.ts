import "server-only";
import { LIMITE_DE_PERGUNTAS_POR_HORA } from "@/dominio/assistente";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/**
 * Limite por usuário, sem infraestrutura nova: conta as perguntas da última hora na própria auditoria (issue 43,
 * D-13). A tabela é append-only e cada pergunta já é registrada nela; isto é só um `count`.
 */
export async function podePerguntarAgora(usuarioId: string): Promise<boolean> {
  const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await criarClienteAdmin()
    .from("auditoria")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", usuarioId)
    .eq("acao", "assistente_pergunta")
    .gte("ocorrido_em", desde);
  if (error) throw new Error(`Falha ao contar perguntas do assistente: ${error.message}`);
  return (count ?? 0) < LIMITE_DE_PERGUNTAS_POR_HORA;
}
