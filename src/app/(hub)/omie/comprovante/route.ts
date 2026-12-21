import { decidirAcesso } from "@/dominio/acesso";
import { registrarAuditoria } from "@/lib/auditoria";
import { carregarSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteOmie, ehSemRegistros } from "@/conectores/omie/cliente";
import { acaoDoComprovante, escolherAnexo, lerLinkDoAnexo, pedidoDeListarAnexos, pedidoDeObterAnexo, type Natureza } from "@/omie/comprovante";

/** Uma página curta, para a aba nova que o link abriu. */
function aviso(status: number, texto: string): Response {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><p>${texto}</p></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * "Comprovante" na linha da conta e do repasse (issue 28, item 4.6 do plano pós-reunião). Abre o anexo mais recente do
 * título no Omie, sem guardar o arquivo: o link do Omie expira, então é pedido a cada clique. Só para título que o Hub
 * enviou, e com a permissão da tela dona (contas ou repasses). Cada abertura vai para a auditoria.
 */
export async function GET(pedido: Request) {
  const chave = new URL(pedido.url).searchParams.get("chave") ?? "";
  if (!/^(PD|HUB)-[A-Z0-9_-]+$/.test(chave) || chave.length > 60) return aviso(400, "Título inválido.");

  const sessao = await carregarSessao();
  const decisao = decidirAcesso(sessao, acaoDoComprovante(chave));
  if (decisao.tipo === "redirecionar" || !sessao) return aviso(401, "Faça login no Hub para ver o comprovante.");
  if (decisao.tipo === "negado") return aviso(403, "Sem permissão para ver este comprovante.");

  const { data: envio, error } = await criarClienteAdmin()
    .from("omie_envios")
    .select("app, natureza, estado, codigo_omie")
    .eq("chave", chave)
    .maybeSingle();
  if (error) throw new Error(`ler o título ${chave}: ${error.message}`);
  if (!envio || envio.estado !== "enviado" || !envio.codigo_omie) return aviso(404, "Este título não está no Omie.");

  const natureza = envio.natureza as Natureza;
  const codigo = String(envio.codigo_omie);
  const omie = criarClienteOmie({ app: envio.app });
  const { servico, call, param } = pedidoDeListarAnexos(natureza, codigo);
  const lista = await omie.chamar(servico, call, param).catch((erro: unknown) => {
    if (ehSemRegistros(erro)) return null;
    throw erro;
  });
  const anexo = escolherAnexo(lista);
  if (!anexo) return aviso(404, "O título ainda não tem comprovante anexado no Omie.");

  const obter = pedidoDeObterAnexo(natureza, codigo, anexo);
  const link = lerLinkDoAnexo(await omie.chamar(obter.servico, obter.call, obter.param));
  if (!link) return aviso(502, "O Omie não devolveu o link do comprovante. Tente de novo em instantes.");

  await registrarAuditoria({
    usuarioId: sessao.usuarioId,
    acao: "comprovante_aberto",
    entidade: "omie_envio",
    entidadeId: chave,
    detalhes: { app: envio.app, codigo_omie: codigo, arquivo: anexo.cNomeArquivo },
  });
  return new Response(null, { status: 302, headers: { Location: link, "Cache-Control": "no-store" } });
}
