import type { Acao } from "@/dominio/permissoes";

/**
 * O comprovante de um título no Omie (issue 28, item 4.6 do plano pós-reunião): o anexo que o financeiro põe no título
 * ao pagar ou receber. O Hub não guarda o arquivo: a cada clique, lista os anexos do título (`geral/anexo`,
 * ListarAnexo), pega o mais recente e pede o link de download (ObterAnexo), que expira (`dDtExpiracao`).
 * Nada daqui fala com o banco nem com o Omie.
 */

export type Natureza = "pagar" | "receber";
export type PedidoAoOmie = { servico: string; call: string; param: Record<string, unknown> };

/** A tabela do anexo no Omie. */
const TABELA: Record<Natureza, string> = { pagar: "conta-pagar", receber: "conta-receber" };

/**
 * Os anexos do título. O `nId` é o código do título no Omie (`codigo_lancamento_omie`, o mesmo de `omie_envios` e de
 * `omie_baixas`). A documentação não diz qual código usar: a confirmar com o primeiro título real.
 */
export function pedidoDeListarAnexos(natureza: Natureza, codigoOmie: string): PedidoAoOmie {
  if (!/^\d+$/.test(codigoOmie)) throw new Error(`Código do título no Omie inválido: ${codigoOmie}`);
  return {
    servico: "geral/anexo",
    call: "ListarAnexo",
    param: { nPagina: 1, nRegPorPagina: 50, cTabela: TABELA[natureza], nId: Number(codigoOmie) },
  };
}

export type AnexoDoOmie = { cTabela: string; nId: number; nIdAnexo: number; cNomeArquivo: string };

const texto = (x: unknown) => (typeof x === "string" ? x.trim() : "");

/** "25/01/2027" e "14:30:00" → "2027-01-25T14:30:00", para ordenar. Sem data, vazio (fica por último). */
function quando(info: unknown): string {
  const i = (info ?? {}) as Record<string, unknown>;
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto(i.dAlt) || texto(i.dInc));
  if (!d) return "";
  const h = /^\d{2}:\d{2}(:\d{2})?$/.test(texto(i.hAlt) || texto(i.hInc)) ? texto(i.hAlt) || texto(i.hInc) : "00:00";
  return `${d[3]}-${d[2]}-${d[1]}T${h}`;
}

/** O anexo mais recente (pela data de alteração, senão a de inclusão), ou null se o título não tem anexo. */
export function escolherAnexo(resposta: unknown): AnexoDoOmie | null {
  const lista = ((resposta ?? {}) as Record<string, unknown>).listaAnexos;
  if (!Array.isArray(lista)) return null;
  const validos = lista
    .map((a) => (a ?? {}) as Record<string, unknown>)
    .filter((a) => Number.isInteger(a.nIdAnexo) && Number(a.nIdAnexo) > 0 && texto(a.cNomeArquivo) !== "")
    .map((a) => ({
      anexo: { cTabela: texto(a.cTabela), nId: Number(a.nId), nIdAnexo: Number(a.nIdAnexo), cNomeArquivo: texto(a.cNomeArquivo) },
      quando: quando(a.info),
    }));
  validos.sort((x, y) => (x.quando < y.quando ? 1 : x.quando > y.quando ? -1 : y.anexo.nIdAnexo - x.anexo.nIdAnexo));
  return validos[0]?.anexo ?? null;
}

export function pedidoDeObterAnexo(natureza: Natureza, codigoOmie: string, anexo: AnexoDoOmie): PedidoAoOmie {
  return {
    servico: "geral/anexo",
    call: "ObterAnexo",
    param: { cTabela: TABELA[natureza], nId: Number(codigoOmie), nIdAnexo: anexo.nIdAnexo, cNomeArquivo: anexo.cNomeArquivo },
  };
}

/** O link de download, só se for https: o Hub redireciona para ele e não segue outro esquema. */
export function lerLinkDoAnexo(resposta: unknown): string | null {
  const link = texto(((resposta ?? {}) as Record<string, unknown>).cLinkDownload);
  try {
    return new URL(link).protocol === "https:" ? link : null;
  } catch {
    return null;
  }
}

/** O título de repasse (`HUB-RPM-…`) é da tela de repasses; os outros, das telas de contas. */
export const acaoDoComprovante = (chave: string): Acao => (chave.startsWith("HUB-RPM-") ? "ver_repasse" : "ver_contas");
