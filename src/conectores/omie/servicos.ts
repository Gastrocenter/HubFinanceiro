/**
 * O que o Hub lê de cada serviço da API do Omie (issue 24). Cada chamada é um POST em
 * `https://app.omie.com.br/api/v1/<servico>/` com `{ call, app_key, app_secret, param: [ ... ] }`.
 *
 * Os nomes das chamadas, das listas e dos campos seguem a documentação pública do Omie. Os que ainda não foram
 * vistos numa resposta real estão marcados "a confirmar": o bruto fica guardado, então um nome errado só atrasa a
 * normalização, nunca perde dado.
 */
export type TipoOmie = "categoria" | "departamento" | "cliente" | "conta_corrente" | "conta_pagar" | "conta_receber" | "movimento";

/** Tipos que viram linha em `omie_registros`. O movimento fica só no bruto até a issue 28 decidir a chave dele. */
export type TipoNormalizado = Exclude<TipoOmie, "movimento">;

type Paginacao = {
  /** Nome do parâmetro da página pedida, do tamanho da página e do total de páginas na resposta. */
  pagina: string;
  porPagina: string;
  totalDePaginas: string;
};

const CLASSICA: Paginacao = { pagina: "pagina", porPagina: "registros_por_pagina", totalDePaginas: "total_de_paginas" };
const MF: Paginacao = { pagina: "nPagina", porPagina: "nRegPorPagina", totalDePaginas: "nTotPaginas" };

export type Servico = {
  servico: string;
  listar: string;
  /** Campo da resposta que traz a lista. */
  lista: string;
  paginacao: Paginacao;
  /** Como pedir "só o que mudou entre estas datas" (dd/mm/aaaa). Sem isto, a varredura lê tudo. */
  filtroDeAlteracao?: (de: string, ate: string) => Record<string, unknown>;
  /** Consulta de um registro só, usada pelo webhook: a chamada e o nome do código no pedido. */
  consultar?: { call: string; campo: string };
};

const alteradosEntre = (de: string, ate: string) => ({
  filtrar_por_data_de: de,
  filtrar_por_data_ate: ate,
  filtrar_apenas_alteracao: "S",
});

export const SERVICOS: Record<TipoOmie, Servico> = {
  categoria: { servico: "geral/categorias", listar: "ListarCategorias", lista: "categoria_cadastro", paginacao: CLASSICA },
  // a confirmar: nome da lista.
  departamento: { servico: "geral/departamentos", listar: "ListarDepartamentos", lista: "departamentos", paginacao: CLASSICA },
  cliente: {
    servico: "geral/clientes",
    listar: "ListarClientes",
    lista: "clientes_cadastro",
    paginacao: CLASSICA,
    filtroDeAlteracao: alteradosEntre,
    consultar: { call: "ConsultarCliente", campo: "codigo_cliente_omie" },
  },
  // a confirmar: nome da lista (o Omie repete o nome da chamada).
  conta_corrente: { servico: "geral/contacorrente", listar: "ListarContasCorrentes", lista: "ListarContasCorrentes", paginacao: CLASSICA },
  conta_pagar: {
    servico: "financas/contapagar",
    listar: "ListarContasPagar",
    lista: "conta_pagar_cadastro",
    paginacao: CLASSICA,
    filtroDeAlteracao: alteradosEntre,
    consultar: { call: "ConsultarContaPagar", campo: "codigo_lancamento_omie" },
  },
  conta_receber: {
    servico: "financas/contareceber",
    listar: "ListarContasReceber",
    lista: "conta_receber_cadastro",
    paginacao: CLASSICA,
    filtroDeAlteracao: alteradosEntre,
    consultar: { call: "ConsultarContaReceber", campo: "codigo_lancamento_omie" },
  },
  movimento: {
    servico: "financas/mf",
    listar: "ListarMovimentos",
    lista: "movimentos",
    paginacao: MF,
    filtroDeAlteracao: (de, ate) => ({ dDtAltDe: de, dDtAltAte: ate }),
  },
};

/** A issue 24 lê em páginas de 50. */
export const REGISTROS_POR_PAGINA = 50;

/** Ordem da varredura: cadastros antes das contas, que apontam para eles. */
export const TIPOS_DA_VARREDURA: readonly TipoOmie[] = [
  "categoria", "departamento", "conta_corrente", "cliente", "conta_pagar", "conta_receber", "movimento",
];

/** O corpo `param` de uma página da listagem. */
export function pedidoDaPagina(tipo: TipoOmie, filtro: Record<string, unknown>, pagina: number): Record<string, unknown> {
  const { paginacao } = SERVICOS[tipo];
  return { ...filtro, [paginacao.pagina]: pagina, [paginacao.porPagina]: REGISTROS_POR_PAGINA };
}

/** "2026-12-04" → "04/12/2026", o formato de data da API do Omie. */
export function dataDoOmie(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}
