import "server-only";
import { cache } from "react";
import { lerTotais } from "@/contas/consultar-contas";
import { filtrosDoPrazo } from "@/contas/fila-de-trabalho";
import { lerFiltros } from "@/contas/filtros";
import { avisosDoMenu, type AvisoDoMenu } from "@/dominio/avisos-do-menu";
import { temPermissao, type Perfil } from "@/dominio/permissoes";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { criarClienteAdmin } from "./supabase/admin";

/**
 * Os números do menu, das duas unidades e de todos os meses. Só conta o que o perfil pode ver. As vencidas usam a mesma
 * função do banco que a fila de Contas, para baterem com a tela. Nunca falha: um número que não veio só não aparece.
 * `cache`: o menu lateral e o de Configurações dividem a contagem da requisição (os `perfis` são os da mesma sessão).
 */
export const contarAvisosDoMenu = cache(async (perfis: readonly Perfil[]): Promise<Record<string, AvisoDoMenu>> => {
  const tentar = async (pode: boolean, contar: () => Promise<number>) => {
    if (!pode) return null;
    try {
      return await contar();
    } catch (erro) {
      console.error("Aviso do menu não contado:", erro);
      return null;
    }
  };
  const contas = temPermissao(perfis, "ver_contas");
  const vencidas = (natureza: "pagar" | "receber") =>
    tentar(contas, async () => {
      const hoje = hojeEmSaoPaulo();
      const filtros = lerFiltros(new URLSearchParams("aba=todas"), hoje);
      return Number((await lerTotais(criarClienteAdmin(), natureza, filtrosDoPrazo("vencidas", filtros, hoje))).contas);
    });
  const [pagarVencidas, receberVencidas, aConciliar, pendencias] = await Promise.all([
    vencidas("pagar"),
    vencidas("receber"),
    tentar(contas, async () => {
      // Linha do extrato sem par em `conciliacoes`: nem conciliada nem ignorada.
      const { count, error } = await criarClienteAdmin()
        .from("extrato_linhas")
        .select("id, conciliacoes(linha_id)", { count: "exact", head: true })
        .is("conciliacoes", null);
      if (error) throw new Error(`movimentos a conciliar: ${error.message}`);
      return count ?? 0;
    }),
    tentar(temPermissao(perfis, "ver_conferencia"), async () => {
      const { count, error } = await criarClienteAdmin().from("pendencias").select("id", { count: "exact", head: true }).eq("estado", "aberta");
      if (error) throw new Error(`pendências abertas: ${error.message}`);
      return count ?? 0;
    }),
  ]);
  return avisosDoMenu({ pagarVencidas, receberVencidas, aConciliar, pendencias });
});
