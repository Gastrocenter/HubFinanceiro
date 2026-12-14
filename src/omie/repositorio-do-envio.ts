import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerTudo } from "@/lib/ler-tudo";
import { SELECT_DA_FILA, type TituloDaFila } from "./envio";
import type { RepositorioDoEnvio } from "./enviar";

/** A fila inteira, ou só estas chaves. Sempre do banco: a tela nunca diz o que vai. */
export function lerFilaDoOmie(db: SupabaseClient, chaves: readonly string[] | null = null): Promise<TituloDaFila[]> {
  return lerTudo<TituloDaFila>(
    (de, ate) =>
      db
        .rpc("fila_do_omie", { p_chaves: chaves })
        .select(SELECT_DA_FILA)
        .order("vencimento")
        .order("chave")
        .range(de, ate) as unknown as PromiseLike<{ data: TituloDaFila[] | null; error: { message: string } | null }>,
    "fila do Omie",
  );
}

/**
 * Os títulos da fila que contêm estas contas (a taxa de cartão vai com o dia inteiro). Uma leitura só: achar as chaves e
 * depois ler a fila por elas calculava a fila inteira duas vezes, e a confirmação estourava o tempo do banco (issue 48).
 */
export function lerFilaDasContas(db: SupabaseClient, ids: readonly number[]): Promise<TituloDaFila[]> {
  return lerTudo<TituloDaFila>(
    (de, ate) =>
      db
        .rpc("fila_do_omie", { p_chaves: null })
        .select(SELECT_DA_FILA)
        .overlaps("contas", [...ids])
        .order("vencimento")
        .order("chave")
        .range(de, ate) as unknown as PromiseLike<{ data: TituloDaFila[] | null; error: { message: string } | null }>,
    "fila do Omie",
  );
}

/** Grava cada resultado no banco, que audita com o usuário. Falha ao gravar para o envio: nada fica sem registro. */
export function repositorioDoEnvio(db: SupabaseClient, usuarioId: string): RepositorioDoEnvio {
  return {
    lerFila: (chaves) => lerFilaDoOmie(db, chaves),
    registrarEnvio: async ({ titulo, payload, codigoOmie, erro, resposta }) => {
      const { error } = await db.rpc("registrar_envio_omie", {
        p_chave: titulo.chave,
        p_app: titulo.app,
        p_natureza: titulo.natureza,
        p_tipo: titulo.tipo,
        p_contas: titulo.contas,
        p_origem: titulo.origem,
        p_payload: payload,
        p_codigo_omie: codigoOmie,
        p_erro: erro,
        p_resposta: resposta ?? null,
        p_usuario: usuarioId,
      });
      if (error) throw new Error(`registrar o envio de ${titulo.chave}: ${error.message}`);
    },
    registrarCadastroCriado: async ({ app, integracao, codigoOmie, nome }) => {
      const { error } = await db.rpc("registrar_cadastro_criado_no_omie", {
        p_app: app,
        p_integracao: integracao,
        p_codigo_omie: codigoOmie,
        p_nome: nome,
        p_usuario: usuarioId,
      });
      if (error) throw new Error(`registrar o cadastro ${integracao}: ${error.message}`);
    },
  };
}
