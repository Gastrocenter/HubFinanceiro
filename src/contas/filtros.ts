import { comparacaoAoTrocarMes, ehMes, escreverSelecao, lerSelecao, mesDe, primeiro, valores, type Busca, type Selecao } from "@/dominio/selecao";
import { lerFiltroDoOmie, type FiltroDoOmie } from "@/omie/estado-da-conta";
import { ehDataIso, periodoDoMes, type Periodo } from "./periodo";

/**
 * Filtros das páginas de contas (issue 11, D-6 e D-7). Moram no endereço da página: painel, cabeçalho da
 * tabela e menu de categorias leem e escrevem o mesmo estado por `lerFiltros` e `filtrosParaBusca`.
 * Valor inválido nunca dá erro: cai no padrão, campo a campo.
 */


/** Data do período: vencimento, entrada (`data_inclusao`) ou pagamento/recebimento (`data_efetivacao`). */
export const TIPOS_DE_DATA = ["vencimento", "entrada", "efetivacao"] as const;
export type TipoDeData = (typeof TIPOS_DE_DATA)[number];

/** Em aberto, paga/recebida, e vencida (em aberto com vencimento antes de hoje em São Paulo). */
export const SITUACOES = ["aberta", "efetivada", "vencida"] as const;
export type SituacaoDoFiltro = (typeof SITUACOES)[number];

/** Mês, comparação e aba vêm do controle comum (issue 12); de / até só estreitam dentro do mês. */
export type FiltrosDeContas = Selecao & {
  de: string;
  ate: string;
  tipoDeData: TipoDeData;
  /** Vazio = todas as situações. Sempre na ordem de `SITUACOES`. */
  situacoes: SituacaoDoFiltro[];
  /** Vazio = todas as categorias. */
  categorias: string[];
  fornecedor: string | null;
  /** Estado no Omie (issue 51): aprovadas, bloqueadas, com erro ou enviadas. Null = todas. */
  aprovacao: FiltroDoOmie | null;
  /** Mostra os gráficos e resumos acima da tabela (`?resumo=1`). Padrão: só a tabela. Não é filtro. */
  resumo: boolean;
};

const umDe = <T extends string>(opcoes: readonly T[], valor: string | undefined, padrao: T): T =>
  opcoes.includes(valor as T) ? (valor as T) : padrao;

const TIPO_DE_DATA_PADRAO: TipoDeData = "vencimento";

/** Lê os filtros do endereço. Padrão: a seleção comum (mês corrente, Stella Central), o mês inteiro, por vencimento. */
export function lerFiltros(busca: Busca, hoje: string): FiltrosDeContas {
  const selecao = lerSelecao(busca, hoje);
  const mes = periodoDoMes(selecao.mes);
  const de = primeiro(busca, "de");
  const ate = primeiro(busca, "ate");
  const datasValidas = de !== undefined && ate !== undefined && ehDataIso(de) && ehDataIso(ate) && de <= ate;
  // Link anterior à issue 12 (só de / até, sem mês): o mês é o da data final, como ao aplicar o painel.
  const periodo = !datasValidas
    ? mes
    : !ehMes(primeiro(busca, "mes"))
      ? comPeriodo(selecao, { de, ate })
      : mes.de <= de && ate <= mes.ate
        ? { de, ate }
        : mes;
  const pedidas = valores(busca, "situacao");
  const fornecedor = primeiro(busca, "fornecedor")?.trim();
  return {
    ...selecao,
    ...periodo,
    tipoDeData: umDe(TIPOS_DE_DATA, primeiro(busca, "data"), TIPO_DE_DATA_PADRAO),
    situacoes: SITUACOES.filter((s) => pedidas.includes(s)),
    categorias: [...new Set(valores(busca, "categoria").map((c) => c.trim()).filter(Boolean))],
    fornecedor: fornecedor ? fornecedor : null,
    aprovacao: lerFiltroDoOmie(primeiro(busca, "aprovacao")),
    resumo: primeiro(busca, "resumo") === "1",
  };
}

/** O período é o mês inteiro, que é o padrão e não conta como filtro. */
const periodoEhPadrao = (f: FiltrosDeContas) => {
  const p = periodoDoMes(f.mes);
  return f.de === p.de && f.ate === p.ate;
};

/** Os filtros como query string (sem "?"), só com o que difere do padrão; o padrão vira "". */
export function filtrosParaBusca(f: FiltrosDeContas, hoje: string): string {
  const busca = new URLSearchParams();
  escreverSelecao(busca, f, hoje);
  if (!periodoEhPadrao(f)) {
    busca.set("de", f.de);
    busca.set("ate", f.ate);
  }
  if (f.tipoDeData !== TIPO_DE_DATA_PADRAO) busca.set("data", f.tipoDeData);
  for (const s of f.situacoes) busca.append("situacao", s);
  for (const c of f.categorias) busca.append("categoria", c);
  if (f.fornecedor) busca.set("fornecedor", f.fornecedor);
  if (f.aprovacao) busca.set("aprovacao", f.aprovacao);
  if (f.resumo) busca.set("resumo", "1");
  return busca.toString();
}

/** Quantos filtros do painel estão fora do padrão, para o botão "Filtros · N". A seleção comum não conta. */
export function filtrosLigados(f: FiltrosDeContas): number {
  return [
    !periodoEhPadrao(f),
    f.tipoDeData !== TIPO_DE_DATA_PADRAO,
    f.situacoes.length > 0,
    f.categorias.length > 0,
    f.fornecedor !== null,
  ].filter(Boolean).length;
}

/** Liga o valor se está desligado, desliga se está ligado; a ordem dos outros fica. */
export const alternar = <T>(lista: readonly T[], valor: T): T[] =>
  lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

/** O link da página com os filtros atuais mais a mudança: é assim que painel, tabela e menu escrevem no endereço. */
export function comFiltros(caminho: string, f: FiltrosDeContas, mudanca: Partial<FiltrosDeContas>, hoje: string): string {
  const busca = filtrosParaBusca({ ...f, ...mudanca }, hoje);
  return busca ? `${caminho}?${busca}` : caminho;
}

/**
 * Um período do painel (atalho ou datas) dentro de um mês só: o mês passa a ser o do fim do período, e o início
 * é cortado no dia 1. A comparação padrão acompanha o mês; a escolhida fica, menos quando vira o próprio mês.
 */
export function comPeriodo(f: Selecao, periodo: Periodo): Pick<FiltrosDeContas, "mes" | "comparar" | "de" | "ate"> {
  const mes = mesDe(periodo.ate);
  const inicio = periodoDoMes(mes).de;
  return {
    mes,
    comparar: comparacaoAoTrocarMes(f, mes),
    de: periodo.de < inicio ? inicio : periodo.de,
    ate: periodo.ate,
  };
}
