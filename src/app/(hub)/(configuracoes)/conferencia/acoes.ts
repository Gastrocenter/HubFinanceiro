"use server";

import { refresh } from "next/cache";
import { podeConferirEmLote } from "@/conferencia/tarefas";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";

const MAXIMO_POR_VEZ = 500;
/** Chamadas ao banco ao mesmo tempo: cada pendência fecha na sua transação. */
const JUNTAS = 10;

/**
 * Fecha pendências à mão, com uma justificativa (D-B; várias de uma vez na issue 59). O banco fecha e audita cada uma na
 * sua transação, e recusa de-para (D-C) e a que já não está aberta: uma recusa não desfaz as outras.
 */
export async function conferirPendencias(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("resolver_pendencia");
  const ids = [...new Set(formulario.getAll("id").map(Number))];
  const justificativa = String(formulario.get("justificativa") ?? "").trim();
  if (ids.length === 0 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return falha("Escolha ao menos uma pendência.");
  if (ids.length > MAXIMO_POR_VEZ) return falha(`Escolha no máximo ${MAXIMO_POR_VEZ} pendências por vez.`);
  if (justificativa === "") return falha("Escreva a justificativa antes de confirmar.");

  const db = criarClienteAdmin();
  if (ids.length > 1) {
    const { data, error } = await db.from("pendencias").select("tipo").in("id", ids);
    if (error) return falha(`Não foi possível ler as pendências: ${error.message}`);
    if ((data ?? []).some((p) => !podeConferirEmLote(p.tipo as string))) return falha("Este tipo de pendência se confere uma por vez.");
  }

  const erros: string[] = [];
  for (let i = 0; i < ids.length; i += JUNTAS) {
    const respostas = await Promise.all(
      ids.slice(i, i + JUNTAS).map((id) => db.rpc("resolver_pendencia", { p_id: id, p_usuario: sessao.usuarioId, p_justificativa: justificativa })),
    );
    for (const { error } of respostas) if (error) erros.push(error.message);
  }
  const feitas = ids.length - erros.length;
  if (feitas > 0) refresh();
  if (erros.length > 0) {
    return falha(feitas === 0 ? `Não foi possível confirmar: ${erros[0]}` : `${feitas} de ${ids.length} confirmadas. As outras continuam abertas: ${erros[0]}`);
  }
  return sucesso(feitas === 1 ? "Pendência conferida e registrada na auditoria." : `${feitas} pendências conferidas e registradas na auditoria.`);
}
