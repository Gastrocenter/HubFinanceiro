import { SERVICOS, type TipoNormalizado, type TipoOmie } from "./servicos";

/** A lista e o total de páginas de uma resposta de listagem. Resposta sem a lista é erro, nunca "zero registros". */
export function lerPaginaDaResposta(tipo: TipoOmie, resposta: unknown): { registros: unknown[]; totalDePaginas: number } {
  const { lista, paginacao, listar } = SERVICOS[tipo];
  const corpo = (resposta ?? {}) as Record<string, unknown>;
  const registros = corpo[lista];
  if (!Array.isArray(registros)) throw new Error(`Resposta de ${listar} sem a lista "${lista}".`);
  const total = Number(corpo[paginacao.totalDePaginas]);
  return { registros, totalDePaginas: Number.isFinite(total) && total > 0 ? total : 1 };
}

export type RegistroOmie = {
  codigoOmie: string;
  codigoIntegracao: string | null;
  descricao: string | null;
  /** Data e hora da última alteração no Omie, em ISO com o fuso de São Paulo. */
  alteradoNoOmie: string | null;
};

type Campos = { codigo: string; integracao?: string; descricao: string[] };

const CAMPOS: Record<TipoNormalizado, Campos> = {
  categoria: { codigo: "codigo", descricao: ["descricao"] },
  departamento: { codigo: "codigo", descricao: ["descricao"] },
  cliente: { codigo: "codigo_cliente_omie", integracao: "codigo_cliente_integracao", descricao: ["razao_social", "nome_fantasia"] },
  conta_corrente: { codigo: "nCodCC", integracao: "cCodCCInt", descricao: ["descricao"] },
  conta_pagar: { codigo: "codigo_lancamento_omie", integracao: "codigo_lancamento_integracao", descricao: ["numero_documento"] },
  conta_receber: { codigo: "codigo_lancamento_omie", integracao: "codigo_lancamento_integracao", descricao: ["numero_documento"] },
};

const texto = (x: unknown) => (typeof x === "string" ? x.trim() || null : typeof x === "number" ? String(x) : null);

/** Os campos que o Hub indexa. O registro inteiro vai junto em `dados`. Sem código do Omie, é erro. */
export function normalizarRegistro(tipo: TipoNormalizado, bruto: unknown): RegistroOmie {
  const r = (bruto ?? {}) as Record<string, unknown>;
  const campos = CAMPOS[tipo];
  const codigoOmie = texto(r[campos.codigo]);
  if (!codigoOmie) throw new Error(`Registro de ${tipo} do Omie sem "${campos.codigo}".`);
  return {
    codigoOmie,
    codigoIntegracao: campos.integracao ? texto(r[campos.integracao]) : null,
    descricao: campos.descricao.map((c) => texto(r[c])).find(Boolean) ?? null,
    alteradoNoOmie: alteracao(r.info),
  };
}

/** `info: { dAlt: "dd/mm/aaaa", hAlt: "hh:mm:ss" }`, como nos cadastros e títulos do Omie. */
function alteracao(info: unknown): string | null {
  const i = (info ?? {}) as Record<string, unknown>;
  const data = typeof i.dAlt === "string" ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(i.dAlt) : null;
  if (!data) return null;
  const hora = typeof i.hAlt === "string" && /^\d{2}:\d{2}:\d{2}$/.test(i.hAlt) ? i.hAlt : "00:00:00";
  return `${data[3]}-${data[2]}-${data[1]}T${hora}-03:00`;
}
