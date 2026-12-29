import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RepositorioDoExtrato } from "@/conectores/omie/extrato";

/** O extrato lido do Omie no Postgres: o bruto em `extrato_leituras`, as linhas por `gravar_extrato` (issue 56). */
export function repositorioDoExtratoNoPostgres(db: SupabaseClient): RepositorioDoExtrato {
  return {
    async salvarLeitura({ app, contaCorrente, de, ate, pedido, bruto }) {
      const { data, error } = await db
        .from("extrato_leituras")
        .insert({ app, conta_corrente: contaCorrente, de, ate, pedido, payload: bruto ?? {} })
        .select("id")
        .single();
      if (error) throw new Error(`Não foi possível guardar o extrato: ${error.message}`);
      return String(data.id);
    },
    async gravarMovimentos(leituraId, _app, _contaCorrente, extrato) {
      const { error } = await db.rpc("gravar_extrato", {
        p_leitura_id: Number(leituraId),
        p_saldos: {
          saldo_anterior: extrato.saldoAnterior,
          saldo_atual: extrato.saldoAtual,
          saldo_conciliado: extrato.saldoConciliado,
        },
        p_movimentos: extrato.movimentos.map((m) => ({
          codigo_omie: m.codigoOmie,
          data: m.data,
          valor: m.valor,
          historico: m.historico,
          documento: m.documento,
          natureza: m.natureza,
          categoria: m.categoria,
          origem: m.origem,
          situacao: m.situacao,
          conciliado_no_omie_em: m.conciliadoNoOmieEm,
          dados: m.dados,
        })),
      });
      if (error) throw new Error(`Não foi possível gravar as linhas do extrato: ${error.message}`);
    },
  };
}
