import { ehFerramenta, type Ferramenta } from "./assistente";
import { linkDasContas } from "./busca-no-hub";
import { formatarData } from "./formatar-data";
import { rotuloDoMes } from "./rotulo-do-mes";

/**
 * O cartão que aparece sob a resposta do assistente com o resultado de uma ferramenta (issue 43).
 *
 * Os números do cartão vêm direto da ferramenta, sem passar pelo modelo: é a mesma leitura da tela, já formatada no
 * servidor. O modelo só resume. O resultado chega do navegador como `unknown` (a parte da mensagem não é tipada no
 * cliente), então cada campo é conferido antes de virar texto; o que não tiver a forma esperada não aparece.
 */
export type LinhaDoCartao = {
  chave: string;
  titulo: string;
  detalhe?: string;
  valor?: string;
  alerta?: boolean;
  href?: string;
};

export type CartaoDoAssistente = {
  titulo: string;
  destaque?: { rotulo: string; valor: string };
  metricas?: { rotulo: string; valor: string }[];
  linhas?: LinhaDoCartao[];
  /** Quantas linhas a ferramenta não mandou (ficam só na tela). */
  restantes?: number;
  aviso?: { texto: string; tom: "neutro" | "alerta" };
  link?: { rotulo: string; href: string };
};

type Objeto = Record<string, unknown>;

const ehObjeto = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);
const numero = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ehMes = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

/** Métricas na ordem dada, sem as que vieram nulas. */
function metricas(pares: [string, unknown][]): { rotulo: string; valor: string }[] {
  return pares.flatMap(([rotulo, v]) => {
    const valor = typeof v === "number" ? v.toLocaleString("pt-BR") : texto(v);
    return valor === undefined ? [] : [{ rotulo, valor }];
  });
}

const comMes = (href: string, mes: unknown) => (ehMes(mes) ? `${href}?mes=${mes}` : href);
const tituloDoMes = (base: string, mes: unknown) => (ehMes(mes) ? `${base} · ${rotuloDoMes(mes)}` : base);

function contas(r: Objeto): CartaoDoAssistente {
  const itens = lista(r.contas).filter(ehObjeto);
  const naturezas = new Set(itens.map((c) => c.natureza));
  const natureza = naturezas.size === 1 && naturezas.has("receber") ? "receber" : "pagar";
  const soUma = naturezas.size === 1;
  const quantidade = numero(r.quantidade) ?? itens.length;
  const ate = texto(r.ate);

  const linhas = itens.map((c, i): LinhaDoCartao => {
    const nat = c.natureza === "receber" ? "receber" : "pagar";
    const fornecedor = texto(c.fornecedor);
    const vencimento = texto(c.vencimento);
    const vencida = c.vencida === true;
    const partes = [
      vencimento ? `${vencida ? "Venceu" : "Vence"} ${formatarData(vencimento)}` : undefined,
      soUma ? undefined : nat === "pagar" ? "A pagar" : "A receber",
      texto(c.categoria),
    ].filter(Boolean);
    return {
      chave: String(numero(c.id) ?? i),
      titulo: fornecedor ?? "Sem fornecedor",
      detalhe: partes.join(" · ") || undefined,
      valor: texto(c.valor),
      alerta: vencida,
      href: linkDasContas(nat, fornecedor ?? null, vencimento ?? null),
    };
  });

  return {
    titulo: `${soUma ? (natureza === "pagar" ? "A pagar" : "A receber") : "Contas"} em aberto${ate ? ` até ${formatarData(ate)}` : ""}`,
    destaque: { rotulo: plural(quantidade, "conta", "contas"), valor: texto(r.total) ?? "—" },
    linhas,
    restantes: numero(r.restantes),
    aviso: quantidade === 0 ? { texto: "Nada em aberto neste período.", tom: "neutro" } : undefined,
    link: { rotulo: natureza === "pagar" ? "Abrir contas a pagar" : "Abrir contas a receber", href: `/contas/${natureza}` },
  };
}

function pendencias(r: Objeto): CartaoDoAssistente {
  const abertas = numero(r.abertas) ?? 0;
  const linhas = lista(r.exemplos)
    .filter(ehObjeto)
    .map((p, i): LinhaDoCartao => {
      const aberta = texto(p.abertaEm);
      return {
        chave: String(numero(p.id) ?? i),
        titulo: texto(p.descricao) ?? texto(p.tipo) ?? "Pendência",
        detalhe: [texto(p.tipo), aberta ? `desde ${formatarData(aberta.slice(0, 10))}` : undefined].filter(Boolean).join(" · ") || undefined,
      };
    });
  return {
    titulo: "Pendências da conferência",
    destaque: { rotulo: "abertas", valor: abertas.toLocaleString("pt-BR") },
    metricas: metricas([["Sem categoria", r.semCategoria]]),
    linhas,
    restantes: numero(r.maisQueAmostra),
    aviso: abertas === 0 ? { texto: "Nenhuma pendência aberta.", tom: "neutro" } : undefined,
    link: { rotulo: "Abrir conferência", href: "/conferencia" },
  };
}

function receita(r: Objeto): CartaoDoAssistente {
  return {
    titulo: tituloDoMes("Receita", r.mes),
    destaque: texto(r.liquido) ? { rotulo: "Líquido", valor: texto(r.liquido)! } : undefined,
    metricas: metricas([["Bruto", r.bruto], ["Glosa", r.glosa], ["Procedimentos", r.procedimentos]]),
    link: { rotulo: "Abrir receita", href: comMes("/receita", r.mes) },
  };
}

function repasses(r: Objeto): CartaoDoAssistente {
  return {
    titulo: tituloDoMes("Repasses", r.mes),
    destaque: texto(r.total) ? { rotulo: "A pagar", valor: texto(r.total)! } : undefined,
    metricas: metricas([["Títulos", r.titulos]]),
    link: { rotulo: "Abrir repasses", href: comMes("/repasses", r.mes) },
  };
}

function indicadores(r: Objeto): CartaoDoAssistente {
  return {
    titulo: tituloDoMes("Indicadores", r.mes),
    metricas: metricas([
      ["Líquido", r.liquido],
      ["Margem de contribuição", r.margemDeContribuicao],
      ["Margem líquida", r.margemLiquida],
      ["EBITDA", r.ebitda],
      ["Ticket médio", r.ticketMedio],
      ["Taxa de glosa", r.taxaDeGlosa],
      ["Prazo de recebimento (dias)", r.pmrDias],
      ["Ponto de equilíbrio", r.pontoDeEquilibrio],
    ]),
    link: { rotulo: "Abrir dashboard", href: comMes("/dashboard", r.mes) },
  };
}

function sincronizacoes(r: Objeto): CartaoDoAssistente {
  const paradas = lista(r.paradas).map(texto).filter((p): p is string => p !== undefined);
  const total = numero(r.total) ?? 0;
  return {
    titulo: "Sincronizações com o ProDoctor",
    aviso:
      paradas.length === 0
        ? { texto: `Todas em dia (${plural(total, "sincronização", "sincronizações")}).`, tom: "neutro" }
        : { texto: `${plural(paradas.length, "parada", "paradas")}: ${paradas.join(", ")}.`, tom: "alerta" },
  };
}

function telas(r: Objeto): CartaoDoAssistente {
  return {
    titulo: "Telas do Hub",
    linhas: lista(r.telas)
      .filter(ehObjeto)
      .flatMap((t): LinhaDoCartao[] => {
        const href = texto(t.href);
        const rotulo = texto(t.rotulo);
        // Só caminho interno do Hub vira link: o resultado passa pelo navegador.
        if (!href || !rotulo || !href.startsWith("/") || href.startsWith("//")) return [];
        return [{ chave: href, titulo: rotulo, detalhe: texto(t.secao), href }];
      }),
  };
}

const MONTAR: Record<Ferramenta, (r: Objeto) => CartaoDoAssistente> = {
  onde_ir: telas,
  pendencias,
  contas_em_aberto: contas,
  repasses_do_mes: repasses,
  receita_do_mes: receita,
  indicadores_do_mes: indicadores,
  saude_das_sincronizacoes: sincronizacoes,
};

/** O cartão de uma ferramenta, ou `null` se o nome não for de ferramenta do Hub ou o resultado não tiver forma. */
export function cartaoDaFerramenta(nome: string, resultado: unknown): CartaoDoAssistente | null {
  if (!ehFerramenta(nome) || !ehObjeto(resultado)) return null;
  if (resultado.erro === "sem_permissao") {
    return { titulo: "Sem acesso", aviso: { texto: "Seu perfil não tem acesso a esta informação.", tom: "alerta" } };
  }
  if (resultado.erro !== undefined) {
    return { titulo: "Consulta falhou", aviso: { texto: "Não consegui consultar agora. Tente de novo.", tom: "alerta" } };
  }
  return MONTAR[nome](resultado);
}

/** O texto curto do estado da consulta, enquanto ela roda e depois. */
export const CONSULTANDO: Record<Ferramenta, string> = {
  onde_ir: "Procurando a tela",
  pendencias: "Lendo a conferência",
  contas_em_aberto: "Lendo as contas em aberto",
  repasses_do_mes: "Lendo os repasses",
  receita_do_mes: "Lendo a receita",
  indicadores_do_mes: "Lendo os indicadores",
  saude_das_sincronizacoes: "Conferindo as sincronizações",
};
