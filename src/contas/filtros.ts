import { comparacaoAoTrocarMes, ehMes, escreverSelecao, lerSelecao, mesDe, primeiro, valores, type Busca, type Selecao } from "@/dominio/selecao";
import { lerFiltroDoOmie, type FiltroDoOmie } from "@/omie/estado-da-conta";
import { rotuloDaForma } from "./forma";
import { ehDataIso, periodoDoMes, somarDias, type Periodo } from "./periodo";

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

/**
 * Os recortes da fila de trabalho que saem do mês (22/12/2026): as contas vencidas de todos os meses e as que vencem nos
 * próximos 7 dias. Com um deles, o período, o tipo de data e a situação são os do recorte, não os do endereço.
 */
export const FILAS = ["vencidas", "vencem"] as const;
export type Fila = (typeof FILAS)[number];

/** A primeira data da consulta das vencidas de todos os meses: antes de qualquer conta do ProDoctor. */
const DESDE_SEMPRE = "2000-01-01";

/** O período, o tipo de data e a situação de um recorte. Vencidas: até ontem, em aberto. Vencem: de hoje a hoje + 7. */
export function consultaDaFila(fila: Fila, hoje: string): Pick<FiltrosDeContas, "de" | "ate" | "tipoDeData" | "situacoes"> {
  return fila === "vencidas"
    ? { de: DESDE_SEMPRE, ate: somarDias(hoje, -1), tipoDeData: "vencimento", situacoes: ["vencida"] }
    : { de: hoje, ate: somarDias(hoje, 7), tipoDeData: "vencimento", situacoes: ["aberta"] };
}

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
  /** Formas de pagamento (`chaveDaForma`). Vazio = todas. */
  formas: string[];
  /** Estado no Omie (issue 51): aprovadas, bloqueadas, com erro ou enviadas. Null = todas. */
  aprovacao: FiltroDoOmie | null;
  /** Vencidas de todos os meses ou que vencem em 7 dias (`?fila=`). Null = o período do endereço. */
  fila: Fila | null;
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
  const pedida = primeiro(busca, "fila");
  const fila = FILAS.includes(pedida as Fila) ? (pedida as Fila) : null;
  return {
    ...selecao,
    ...periodo,
    tipoDeData: umDe(TIPOS_DE_DATA, primeiro(busca, "data"), TIPO_DE_DATA_PADRAO),
    situacoes: SITUACOES.filter((s) => pedidas.includes(s)),
    categorias: [...new Set(valores(busca, "categoria").map((c) => c.trim()).filter(Boolean))],
    fornecedor: fornecedor ? fornecedor : null,
    formas: [...new Set(valores(busca, "forma").map((f) => f.trim()).filter(Boolean))],
    aprovacao: lerFiltroDoOmie(primeiro(busca, "aprovacao")),
    fila,
    ...(fila ? consultaDaFila(fila, hoje) : {}),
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
  // Com um recorte da fila, o período, o tipo de data e a situação são os dele: só o recorte vai no endereço.
  if (f.fila) busca.set("fila", f.fila);
  else {
    if (!periodoEhPadrao(f)) {
      busca.set("de", f.de);
      busca.set("ate", f.ate);
    }
    if (f.tipoDeData !== TIPO_DE_DATA_PADRAO) busca.set("data", f.tipoDeData);
    for (const s of f.situacoes) busca.append("situacao", s);
  }
  for (const c of f.categorias) busca.append("categoria", c);
  if (f.fornecedor) busca.set("fornecedor", f.fornecedor);
  for (const forma of f.formas) busca.append("forma", forma);
  if (f.aprovacao) busca.set("aprovacao", f.aprovacao);
  return busca.toString();
}

/** Liga o valor se está desligado, desliga se está ligado; a ordem dos outros fica. */
export const alternar = <T>(lista: readonly T[], valor: T): T[] =>
  lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

/** Os campos que o recorte da fila decide: mudar um deles sai do recorte. */
const DA_FILA = ["mes", "de", "ate", "tipoDeData", "situacoes"] as const;

/**
 * O link da página com os filtros atuais mais a mudança: é assim que painel, tabela e menu escrevem no endereço. Mudar o
 * período, o tipo de data ou a situação sai do recorte da fila; ao sair, volta ao mês inteiro por vencimento, menos o que
 * a própria mudança pediu.
 */
export function comFiltros(caminho: string, f: FiltrosDeContas, mudanca: Partial<FiltrosDeContas>, hoje: string): string {
  const proximos: FiltrosDeContas = { ...f, ...mudanca };
  if (!("fila" in mudanca) && DA_FILA.some((k) => k in mudanca)) proximos.fila = null;
  if (f.fila && !proximos.fila) {
    const mes = periodoDoMes(proximos.mes);
    proximos.de = mudanca.de ?? mes.de;
    proximos.ate = mudanca.ate ?? mes.ate;
    proximos.tipoDeData = mudanca.tipoDeData ?? TIPO_DE_DATA_PADRAO;
    proximos.situacoes = mudanca.situacoes ?? [];
  }
  const busca = filtrosParaBusca(proximos, hoje);
  return busca ? `${caminho}?${busca}` : caminho;
}

/** Um filtro ligado, como chip com "✕": o texto e a mudança que o desliga. */
export type FiltroAtivo = { chave: string; rotulo: string; mudanca: Partial<FiltrosDeContas> };

/**
 * Os filtros do painel que estão ligados, para os chips acima da tabela (22/12/2026). Antes, o fornecedor que vinha de
 * um link só aparecia abrindo o painel. A fila, a seleção comum e o estado no Omie têm controle próprio e não entram.
 */
export function filtrosAtivos(
  f: FiltrosDeContas,
  textos: { efetivada: string; efetivacao: string; pessoa: string; nomeDaCategoria: (slug: string) => string },
): FiltroAtivo[] {
  const ativos: FiltroAtivo[] = [];
  const data = (iso: string) => iso.split("-").reverse().join("/");
  if (!f.fila) {
    const mes = periodoDoMes(f.mes);
    if (!periodoEhPadrao(f)) {
      ativos.push({
        chave: "periodo",
        rotulo: f.de === f.ate ? `Dia ${data(f.de)}` : `De ${data(f.de)} a ${data(f.ate)}`,
        mudanca: { de: mes.de, ate: mes.ate },
      });
    }
    if (f.tipoDeData !== TIPO_DE_DATA_PADRAO) {
      ativos.push({
        chave: "data",
        rotulo: `Por ${f.tipoDeData === "entrada" ? "data de entrada" : textos.efetivacao.toLowerCase()}`,
        mudanca: { tipoDeData: TIPO_DE_DATA_PADRAO },
      });
    }
    const nomes: Record<SituacaoDoFiltro, string> = { aberta: "A vencer", vencida: "Vencida", efetivada: textos.efetivada };
    for (const s of f.situacoes) {
      ativos.push({ chave: `situacao-${s}`, rotulo: nomes[s], mudanca: { situacoes: f.situacoes.filter((x) => x !== s) } });
    }
  }
  for (const c of f.categorias) {
    ativos.push({ chave: `categoria-${c}`, rotulo: textos.nomeDaCategoria(c), mudanca: { categorias: f.categorias.filter((x) => x !== c) } });
  }
  for (const forma of f.formas) {
    ativos.push({ chave: `forma-${forma}`, rotulo: rotuloDaForma(forma), mudanca: { formas: f.formas.filter((x) => x !== forma) } });
  }
  if (f.fornecedor) ativos.push({ chave: "fornecedor", rotulo: `${textos.pessoa}: ${f.fornecedor}`, mudanca: { fornecedor: null } });
  return ativos;
}

/** Desliga todos os filtros do painel e a fila: volta ao mês inteiro da seleção comum, por vencimento. */
export function semFiltros(f: FiltrosDeContas): Partial<FiltrosDeContas> {
  return { ...periodoDoMes(f.mes), tipoDeData: TIPO_DE_DATA_PADRAO, situacoes: [], categorias: [], fornecedor: null, formas: [], aprovacao: null, fila: null };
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
