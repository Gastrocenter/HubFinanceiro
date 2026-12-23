"use server";

import { gruposDaBusca, gruposPermitidos, textoDaBusca, type GrupoDeAchados, type ResultadoDoBanco } from "@/dominio/busca-no-hub";
import { carregarSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/**
 * A busca do topo nos dados do Hub (22/12/2026). Ação do servidor (POST), não rota GET: o texto buscado pode ser nome
 * de pessoa e não deve ficar no endereço nem nos logs de acesso. Cada grupo só vem se o perfil abre a tela de destino.
 */
export async function buscarNoHub(texto: string): Promise<GrupoDeAchados[]> {
  const sessao = await carregarSessao();
  if (!sessao?.ativo) return [];
  const termo = textoDaBusca(texto);
  if (!termo) return [];

  const pode = gruposPermitidos(sessao.perfis);
  if (!pode.profissionais && !pode.convenios && !pode.contas) return [];

  const { data, error } = await criarClienteAdmin().rpc("buscar_no_hub", {
    p_texto: termo,
    p_profissionais: pode.profissionais,
    p_convenios: pode.convenios,
    p_contas: pode.contas,
  });
  if (error) throw new Error(`Falha na busca: ${error.message}`);
  return gruposDaBusca((data ?? {}) as ResultadoDoBanco);
}
