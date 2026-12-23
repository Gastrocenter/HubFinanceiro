/**
 * Seleção comum às telas do Hub (issue 12): o mês do período, o mês de comparação e a aba de unidade.
 * Mora no endereço (`mes`, `comparar`, `aba`) e acompanha a navegação entre telas. Valor inválido cai no
 * padrão, campo a campo; o padrão não é escrito no endereço.
 */

// Todas vem primeiro e é a aba com que toda tela abre (22/12/2026); antes abria em Stella Central (issue 12).
export const ABAS = ["todas", "stella", "sabin"] as const;
export type Aba = (typeof ABAS)[number];

/** "AAAA-MM". */
export type Mes = string;

export type Selecao = { mes: Mes; comparar: Mes; aba: Aba };

/** O que o Next entrega em `searchParams`, ou um `URLSearchParams`. */
export type Busca = Record<string, string | string[] | undefined> | URLSearchParams;

export const ABA_PADRAO: Aba = "todas";
export const ROTULO_DA_ABA: Record<Aba, string> = { stella: "Stella Central", sabin: "Sabin", todas: "Todas" };
const CHAVES = ["mes", "comparar", "aba"] as const;

export const valores = (busca: Busca, chave: string): string[] => {
  if (busca instanceof URLSearchParams) return busca.getAll(chave);
  const v = busca[chave];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
};
export const primeiro = (busca: Busca, chave: string) => valores(busca, chave)[0];

/** O dia de calendário em São Paulo no instante dado, como data ISO ("2026-11-26"). */
export const hojeEmSaoPaulo = (agora: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);

/** O mês de uma data ISO: "2026-11-26" → "2026-11". */
export const mesDe = (dataIso: string): Mes => dataIso.slice(0, 7);

/** Mês "AAAA-MM" válido, de 2000 a 2099. */
export const ehMes = (texto: string | undefined): texto is Mes => texto !== undefined && /^20\d{2}-(0[1-9]|1[0-2])$/.test(texto);

/** O mês somado de `n` meses (negativo volta). */
export function somarMeses(mes: Mes, n: number): Mes {
  const [ano, m] = mes.split("-").map(Number);
  return mesDe(new Date(Date.UTC(ano, m - 1 + n, 1)).toISOString());
}

/** Lê a seleção do endereço. `hoje` é a data ISO em São Paulo. */
export function lerSelecao(busca: Busca, hoje: string): Selecao {
  const pedido = primeiro(busca, "mes");
  const mes = ehMes(pedido) ? pedido : mesDe(hoje);
  const comparado = primeiro(busca, "comparar");
  const aba = primeiro(busca, "aba");
  return {
    mes,
    comparar: ehMes(comparado) && comparado !== mes ? comparado : somarMeses(mes, -1),
    aba: ABAS.includes(aba as Aba) ? (aba as Aba) : ABA_PADRAO,
  };
}

/**
 * O mês de comparação de um número que mostra `mes` (o painel mostra o último mês com dado, não o escolhido). A
 * comparação do endereço só vale se foi escolhida para esse mesmo mês; senão, o mês anterior ao do número.
 */
export function comparacaoDoMes(busca: Busca, mes: Mes, hoje: string): Mes {
  const selecao = lerSelecao(busca, hoje);
  return selecao.mes === mes ? selecao.comparar : somarMeses(mes, -1);
}

/**
 * A comparação quando o mês passa a ser `mes`: a escolhida (diferente do mês anterior) fica, menos quando vira o
 * próprio mês; a padrão acompanha o mês novo.
 */
export function comparacaoAoTrocarMes(antes: Selecao, mes: Mes): Mes {
  const escolhida = antes.comparar !== somarMeses(antes.mes, -1);
  return escolhida && antes.comparar !== mes ? antes.comparar : somarMeses(mes, -1);
}

/** Escreve a seleção em `busca`, só o que difere do padrão; os outros parâmetros ficam onde estavam. */
export function escreverSelecao(busca: URLSearchParams, s: Selecao, hoje: string): void {
  const padrao: Selecao = { mes: mesDe(hoje), comparar: somarMeses(s.mes, -1), aba: ABA_PADRAO };
  for (const chave of CHAVES) {
    if (s[chave] === padrao[chave]) busca.delete(chave);
    else busca.set(chave, s[chave]);
  }
}

/**
 * O endereço atual (query sem "?") com a seleção mudada. Trocar o mês tira o período de / até das contas, que só
 * vale dentro de um mês.
 */
export function mudarSelecao(atual: string, mudanca: Partial<Selecao>, hoje: string): string {
  const busca = new URLSearchParams(atual);
  const antes = lerSelecao(busca, hoje);
  const mes = mudanca.mes ?? antes.mes;
  const comparar = mudanca.comparar !== undefined && mudanca.comparar !== mes ? mudanca.comparar : comparacaoAoTrocarMes(antes, mes);
  if (mes !== antes.mes) {
    busca.delete("de");
    busca.delete("ate");
  }
  escreverSelecao(busca, { mes, comparar, aba: mudanca.aba ?? antes.aba }, hoje);
  return busca.toString();
}

/** O link de outra tela levando mês, comparação e aba do endereço atual; o que o link já traz não muda. */
export function levarSelecao(href: string, atual: string): string {
  const [caminho, query = ""] = href.split("?");
  const destino = new URLSearchParams(query);
  const origem = new URLSearchParams(atual);
  for (const chave of CHAVES) {
    const valor = origem.get(chave);
    if (valor !== null && !destino.has(chave)) destino.set(chave, valor);
  }
  const busca = destino.toString();
  return busca ? `${caminho}?${busca}` : caminho;
}

/**
 * Os meses que o controle oferece, do mais novo ao mais velho: os 12 anteriores ao corrente (o que a sync guarda),
 * o corrente e os 2 seguintes, mais o escolhido se estiver fora. A comparação não oferece o próprio mês.
 */
export function mesesDoControle(s: Selecao, hoje: string): { periodo: Mes[]; comparar: Mes[] } {
  const corrente = mesDe(hoje);
  const novoAoVelho = (lista: Mes[]) => [...new Set(lista)].sort().reverse();
  const periodo = novoAoVelho([...Array.from({ length: 15 }, (_, i) => somarMeses(corrente, 2 - i)), s.mes]);
  return { periodo, comparar: novoAoVelho([...periodo, s.comparar]).filter((m) => m !== s.mes) };
}

/** O `searchParams` do Next como query string (sem "?"), para montar links no servidor. */
export function paraQuery(busca: Busca): string {
  if (busca instanceof URLSearchParams) return busca.toString();
  const q = new URLSearchParams();
  for (const chave of Object.keys(busca)) for (const valor of valores(busca, chave)) q.append(chave, valor);
  return q.toString();
}
