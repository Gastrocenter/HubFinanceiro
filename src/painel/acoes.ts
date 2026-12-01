import { comFiltros, lerFiltros, type FiltrosDeContas, type SituacaoDoFiltro } from "@/contas/filtros";
import { periodoDoMes, somarDias } from "@/contas/periodo";
import type { Natureza } from "@/contas/consultar-contas";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { mesDe, somarMeses, type Aba, type Mes } from "@/dominio/selecao";
import { compararValores, somarValores, type ValorExato } from "@/dominio/valor";

/**
 * Agregador do painel (não é um domínio): junta contas, repasse, pendências e sincronizações num quadro só.
 *
 * Quadro "o que fazer hoje" (issue 19): Vencido → Vence hoje → Esta semana → Em dia. Os cartões se movem sozinhos pela
 * data e pela situação; o Hub não muda nada no ProDoctor.
 */
export const COLUNAS = ["vencido", "hoje", "semana", "em_dia"] as const;
export type Coluna = (typeof COLUNAS)[number];

/** Conta em aberto (a pagar ou a receber) vinda de `listar_contas`, a mesma lista das páginas de contas. */
export type ContaEmAberto = {
  id: number;
  natureza: Natureza;
  /** Data ISO do vencimento. */
  vencimento: string;
  valor: ValorExato;
  categoria: string;
  categoriaSlug: string;
  fornecedor: string | null;
};

export type TipoDeAcao = "contas_pagar" | "contas_receber" | "repasse" | "pendencias" | "sem_categoria" | "sincronizacoes";

export type Cartao = {
  chave: string;
  tipo: TipoDeAcao;
  titulo: string;
  /** Linha de baixo: valor formatado e contexto. */
  texto: string;
  /** Maiores categorias (contas) ou outro detalhe curto. */
  detalhe: string;
  href: string;
  /** Soma exata do cartão, quando é de contas (para ordenar e conferir). */
  valor: ValorExato | null;
  /** No cartão agrupado: quantas contas do mesmo grupo foram para cartão próprio, acima do corte. */
  acimaDoCorte: number;
};

export type Quadro = Record<Coluna, Cartao[]>;

/** Os tipos de ação ausentes são os que o perfil não pode abrir: o cartão não aparece. */
export type EntradaDoQuadro = {
  /** Data ISO de hoje em São Paulo. */
  hoje: string;
  aba: Aba;
  /** Conta acima deste valor ganha cartão próprio. */
  corte: ValorExato;
  contas?: ContaEmAberto[];
  repasse?: { mes: Mes; centavos: string; titulos: number } | null;
  pendencias?: number;
  semCategoria?: number;
  sincronizacoesParadas?: string[];
};

/** Contas acima de R$ 5.000 ganham cartão próprio (issue 19). Constante até alguém precisar editar (issue futura). */
export const CORTE_DO_CARTAO_PROPRIO: ValorExato = "5000";

/** O domingo da semana de `hoje` (a semana vai de segunda a domingo); num domingo, o próprio dia. */
export function fimDaSemana(hoje: string): string {
  const [a, m, d] = hoje.split("-").map(Number);
  const diaDaSemana = new Date(Date.UTC(a, m - 1, d)).getUTCDay(); // 0 = domingo
  return somarDias(hoje, (7 - diaDaSemana) % 7);
}

/** A coluna de uma conta em aberto pelo vencimento; depois deste domingo, fora do quadro (`null`). */
export function colunaDaConta(vencimento: string, hoje: string): Exclude<Coluna, "em_dia"> | null {
  if (vencimento < hoje) return "vencido";
  if (vencimento === hoje) return "hoje";
  return vencimento <= fimDaSemana(hoje) ? "semana" : null;
}

const menorData = (a: string, b: string) => (a <= b ? a : b);
const maiorData = (a: string, b: string) => (a >= b ? a : b);

/** O filtro da tela de contas que mostra exatamente o grupo (coluna e mês) — o mesmo que somou o cartão. */
function filtroDoGrupo(coluna: Exclude<Coluna, "em_dia">, mes: Mes, hoje: string): Partial<FiltrosDeContas> {
  const doMes = periodoDoMes(mes);
  const situacoes: SituacaoDoFiltro[] = coluna === "vencido" ? ["vencida"] : ["aberta"];
  const periodo =
    coluna === "vencido"
      ? doMes
      : coluna === "hoje"
        ? { de: hoje, ate: hoje }
        : { de: maiorData(somarDias(hoje, 1), doMes.de), ate: menorData(fimDaSemana(hoje), doMes.ate) };
  return { mes, comparar: somarMeses(mes, -1), ...periodo, situacoes };
}

const NOME_DA_NATUREZA: Record<Natureza, string> = { pagar: "a pagar", receber: "a receber" };
const TIPO_DA_NATUREZA: Record<Natureza, TipoDeAcao> = { pagar: "contas_pagar", receber: "contas_receber" };

function tituloDoGrupo(n: number, natureza: Natureza, coluna: Exclude<Coluna, "em_dia">, mes: Mes) {
  const contas = `${n} ${n === 1 ? "conta" : "contas"} ${NOME_DA_NATUREZA[natureza]}`;
  if (coluna === "vencido") return `${contas} ${n === 1 ? "vencida" : "vencidas"} em ${rotuloDoMes(mes)}`;
  if (coluna === "hoje") return `${contas} ${n === 1 ? "vence" : "vencem"} hoje`;
  return `${contas} ${n === 1 ? "vence" : "vencem"} esta semana`;
}

const ROTULO_DA_COLUNA_NO_SINGULAR: Record<Exclude<Coluna, "em_dia">, string> = {
  vencido: "vencida",
  hoje: "vence hoje",
  semana: "vence esta semana",
};

/** As maiores categorias de um grupo, por valor. */
function maioresCategorias(contas: readonly ContaEmAberto[], quantas = 3) {
  const porCategoria = new Map<string, ValorExato[]>();
  for (const c of contas) porCategoria.set(c.categoria, [...(porCategoria.get(c.categoria) ?? []), c.valor]);
  return [...porCategoria]
    .map(([categoria, valores]) => ({ categoria, total: somarValores(valores) }))
    .sort((a, b) => compararValores(b.total, a.total) || a.categoria.localeCompare(b.categoria, "pt-BR"))
    .slice(0, quantas)
    .map((c) => c.categoria);
}

function cartoesDeContas(entrada: EntradaDoQuadro, contas: readonly ContaEmAberto[]) {
  const { hoje, aba, corte } = entrada;
  const base = { ...lerFiltros({}, hoje), aba };
  const cartoes: (Cartao & { coluna: Coluna })[] = [];
  const grupos = new Map<string, { natureza: Natureza; coluna: Exclude<Coluna, "em_dia">; mes: Mes; contas: ContaEmAberto[]; grandes: number }>();

  for (const c of contas) {
    const coluna = colunaDaConta(c.vencimento, hoje);
    if (!coluna) continue;
    const mes = mesDe(c.vencimento);
    const filtro = filtroDoGrupo(coluna, mes, hoje);
    const chave = `${c.natureza}:${coluna}:${mes}`;
    const grupo = grupos.get(chave) ?? { natureza: c.natureza, coluna, mes, contas: [], grandes: 0 };
    grupos.set(chave, grupo);
    if (compararValores(c.valor, corte) > 0) {
      // Cartão próprio, e fora do agrupado.
      grupo.grandes++;
      cartoes.push({
        coluna,
        chave: `conta:${c.id}`,
        tipo: TIPO_DA_NATUREZA[c.natureza],
        titulo: `Conta ${NOME_DA_NATUREZA[c.natureza]} ${ROTULO_DA_COLUNA_NO_SINGULAR[coluna]}${c.fornecedor ? ` · ${c.fornecedor}` : ""}`,
        texto: formatarReais(c.valor),
        detalhe: `${c.categoria} · vence ${formatarData(c.vencimento)}`,
        href: comFiltros(`/contas/${c.natureza}`, base, { ...filtro, de: c.vencimento, ate: c.vencimento, fornecedor: c.fornecedor }, hoje),
        valor: c.valor,
        acimaDoCorte: 0,
      });
      continue;
    }
    grupo.contas.push(c);
  }

  for (const [chave, g] of grupos) {
    if (g.contas.length === 0) continue;
    const valor = somarValores(g.contas.map((c) => c.valor));
    cartoes.push({
      coluna: g.coluna,
      chave: `grupo:${chave}`,
      tipo: TIPO_DA_NATUREZA[g.natureza],
      titulo: tituloDoGrupo(g.contas.length, g.natureza, g.coluna, g.mes),
      texto: formatarReais(valor),
      detalhe: maioresCategorias(g.contas).join(", "),
      href: comFiltros(`/contas/${g.natureza}`, base, filtroDoGrupo(g.coluna, g.mes, hoje), hoje),
      valor,
      acimaDoCorte: g.grandes,
    });
  }
  return cartoes;
}

/**
 * Distribui as ações do dia nas colunas do quadro. Contas em aberto: uma por (natureza, coluna, mês do vencimento),
 * para que o clique abra a tela de contas com o mesmo filtro (a tela trabalha dentro de um mês, issue 12); a acima do
 * corte tem cartão próprio e sai do agrupado. Tipo sem nada a fazer vai para "Em dia". Dentro da coluna, o maior valor
 * primeiro; os cartões sem valor depois, na ordem dos tipos.
 */
export function distribuirAcoes(entrada: EntradaDoQuadro): Quadro {
  const cartoes: (Cartao & { coluna: Coluna })[] = [];
  const emDia = (tipo: TipoDeAcao, titulo: string, href: string) =>
    cartoes.push({ coluna: "em_dia", chave: `em-dia:${tipo}`, tipo, titulo, texto: "", detalhe: "", href, valor: null, acimaDoCorte: 0 });
  const acao = (coluna: Coluna, tipo: TipoDeAcao, titulo: string, texto: string, href: string) =>
    cartoes.push({ coluna, chave: tipo, tipo, titulo, texto, detalhe: "", href, valor: null, acimaDoCorte: 0 });

  if (entrada.contas) {
    const deContas = cartoesDeContas(entrada, entrada.contas);
    cartoes.push(...deContas);
    const base = { ...lerFiltros({}, entrada.hoje), aba: entrada.aba };
    for (const natureza of ["pagar", "receber"] as const) {
      const tipo = TIPO_DA_NATUREZA[natureza];
      if (!deContas.some((c) => c.tipo === tipo)) {
        emDia(tipo, `Contas ${NOME_DA_NATUREZA[natureza]} em dia`, comFiltros(`/contas/${natureza}`, base, {}, entrada.hoje));
      }
    }
  }
  if (entrada.repasse !== undefined) {
    const r = entrada.repasse;
    if (r && r.titulos > 0) {
      acao("semana", "repasse", `Repasse de ${rotuloDoMes(r.mes)}`, `${formatarCentavos(r.centavos)} em ${r.titulos} ${r.titulos === 1 ? "título" : "títulos"}`, `/repasses?mes=${r.mes}`);
    } else emDia("repasse", "Nenhum repasse no mês", "/repasses");
  }
  if (entrada.pendencias !== undefined) {
    const n = entrada.pendencias;
    // Todas as abertas, como a lista da conferência que o clique abre (inclui as de item sem categoria).
    if (n > 0) acao("hoje", "pendencias", `${n} ${n === 1 ? "pendência aberta" : "pendências abertas"}`, "Na conferência, a revisar", "/conferencia");
    else emDia("pendencias", "Nenhuma pendência aberta", "/conferencia");
  }
  if (entrada.semCategoria !== undefined) {
    const n = entrada.semCategoria;
    if (n > 0) acao("hoje", "sem_categoria", `${n} ${n === 1 ? "item sem categoria" : "itens sem categoria"}`, "Ligar a uma categoria do Hub", "/cadastros/categorias");
    else emDia("sem_categoria", "Todo item tem categoria", "/cadastros/categorias");
  }
  if (entrada.sincronizacoesParadas !== undefined) {
    const paradas = entrada.sincronizacoesParadas;
    if (paradas.length > 0) {
      acao("vencido", "sincronizacoes", `Sincronização parada: ${paradas.join(", ")}`, "Mais de 24 h sem concluir", "/conferencia");
    } else emDia("sincronizacoes", "Sincronizações em dia", "/conferencia");
  }

  const quadro: Quadro = { vencido: [], hoje: [], semana: [], em_dia: [] };
  for (const { coluna, ...c } of cartoes) quadro[coluna].push(c);
  for (const coluna of COLUNAS) {
    quadro[coluna].sort((a, b) => {
      if (a.valor !== null && b.valor !== null) return compararValores(b.valor, a.valor);
      return a.valor !== null ? -1 : b.valor !== null ? 1 : 0;
    });
  }
  return quadro;
}
