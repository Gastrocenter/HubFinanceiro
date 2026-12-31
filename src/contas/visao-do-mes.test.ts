import { describe, expect, it } from "vitest";
import { lerFiltros, type FiltrosDeContas } from "./filtros";
import {
  filtroDoBloco,
  linkDaConta,
  linkDoBloco,
  linkDoResumo,
  situacaoAtivaNoResumo,
  situacaoDaLinha,
  vencidosPorMes,
} from "./visao-do-mes";

const hoje = "2026-11-26";
const comFiltrosLigados: FiltrosDeContas = {
  ...lerFiltros({}, hoje),
  aba: "sabin",
  de: "2026-11-10",
  ate: "2026-11-12",
  tipoDeData: "efetivacao",
  situacoes: ["aberta"],
  categorias: ["aluguel"],
  fornecedor: "Cemig",
};

const busca = (href: string) => new URL(href, "http://hub").searchParams;

describe("filtroDoBloco", () => {
  it("é o mês inteiro pelo vencimento, na situação pedida, sem categoria nem fornecedor, e mantém a aba", () => {
    expect(filtroDoBloco(comFiltrosLigados, ["vencida"])).toEqual({
      ...comFiltrosLigados,
      de: "2026-11-01",
      ate: "2026-11-30",
      tipoDeData: "vencimento",
      situacoes: ["vencida"],
      categorias: [],
      fornecedor: null,
      formas: [],
    });
  });

  it("noutro mês, a comparação passa a ser o mês anterior a ele", () => {
    const f = filtroDoBloco(comFiltrosLigados, ["efetivada"], "2026-08");
    expect(f).toMatchObject({ mes: "2026-08", comparar: "2026-07", de: "2026-08-01", ate: "2026-08-31" });
  });

  it("o link abre a tabela com esse filtro no endereço", () => {
    const q = busca(linkDoBloco("/contas/pagar", filtroDoBloco(comFiltrosLigados, ["aberta"]), hoje));
    expect(q.getAll("situacao")).toEqual(["aberta"]);
    expect(q.get("aba")).toBe("sabin");
    expect(q.has("de") || q.has("categoria") || q.has("fornecedor") || q.has("data")).toBe(false);
  });
});

describe("vencidosPorMes", () => {
  it("soma por mês só as contas da natureza vencidas antes de hoje, do mês mais recente ao mais antigo", () => {
    const contas = [
      { natureza: "pagar" as const, vencimento: "2026-10-03", valor: "10.10" },
      { natureza: "pagar" as const, vencimento: "2026-10-30", valor: "0.20" },
      { natureza: "pagar" as const, vencimento: "2026-11-25", valor: "5" },
      { natureza: "pagar" as const, vencimento: "2026-11-26", valor: "999" }, // vence hoje: ainda não venceu
      { natureza: "receber" as const, vencimento: "2026-09-01", valor: "7" },
    ];
    expect(vencidosPorMes(contas, "pagar", hoje)).toEqual([
      { mes: "2026-11", contas: 1, total: "5" },
      { mes: "2026-10", contas: 2, total: "10.3" },
    ]);
  });
});

describe("linkDaConta", () => {
  it("abre o dia do vencimento, na situação e no fornecedor da conta, no mês dela", () => {
    const q = busca(linkDaConta({ natureza: "pagar", vencimento: "2027-01-05", fornecedor: "Cemig" }, "efetivada", "sabin", hoje));
    expect(Object.fromEntries(q)).toMatchObject({ mes: "2027-01", de: "2027-01-05", ate: "2027-01-05", situacao: "efetivada", fornecedor: "Cemig", aba: "sabin" });
  });
});

describe("situacaoDaLinha", () => {
  it("paga e recebida são efetivadas; em aberto vencida ou não", () => {
    expect(situacaoDaLinha({ situacao: "PAGA", vencida: false })).toBe("efetivada");
    expect(situacaoDaLinha({ situacao: "RECEBIDA", vencida: false })).toBe("efetivada");
    expect(situacaoDaLinha({ situacao: "PAGAR", vencida: true })).toBe("vencida");
    expect(situacaoDaLinha({ situacao: "RECEBER", vencida: false })).toBe("aberta");
  });
});

describe("linkDoResumo", () => {
  it("liga a situação do cartão ou fatia mantendo os outros filtros", () => {
    const q = busca(linkDoResumo("/contas/pagar", comFiltrosLigados, "vencida", hoje));
    expect(q.getAll("situacao")).toEqual(["vencida"]);
    expect(q.get("aba")).toBe("sabin");
    expect(q.get("categoria")).toBe("aluguel");
    expect(q.get("fornecedor")).toBe("Cemig");
    expect(q.get("data")).toBe("efetivacao");
  });

  it("se a situação já é a única ligada, o mesmo clique a remove sem perder o resto", () => {
    const f: FiltrosDeContas = { ...lerFiltros({}, hoje), situacoes: ["aberta"], categorias: ["aluguel"] };
    const q = busca(linkDoResumo("/contas/pagar", f, "aberta", hoje));
    expect(q.getAll("situacao")).toEqual([]);
    expect(q.get("categoria")).toBe("aluguel");
    expect(situacaoAtivaNoResumo(f)).toBe("aberta");
  });

  it("com várias situações, nenhuma fatia fica destacada e o clique substitui pela escolhida", () => {
    const f: FiltrosDeContas = { ...lerFiltros({}, hoje), situacoes: ["aberta", "vencida"] };
    expect(situacaoAtivaNoResumo(f)).toBeNull();
    const q = busca(linkDoResumo("/contas/pagar", f, "efetivada", hoje));
    expect(q.getAll("situacao")).toEqual(["efetivada"]);
  });

  it("na fila de vencidas, o cartão Vencido repete a fila e continua destacado", () => {
    const f = lerFiltros(new URLSearchParams("fila=vencidas"), hoje);
    const url = linkDoResumo("/contas/pagar", f, "vencida", hoje);
    expect(url).toBe("/contas/pagar?fila=vencidas");
    expect(situacaoAtivaNoResumo(f)).toBe("vencida");
  });

  it("na fila de vencem, o cartão A vencer repete a fila e continua destacado", () => {
    const f = lerFiltros(new URLSearchParams("fila=vencem"), hoje);
    const url = linkDoResumo("/contas/pagar", f, "aberta", hoje);
    expect(url).toBe("/contas/pagar?fila=vencem");
    expect(situacaoAtivaNoResumo(f)).toBe("aberta");
  });
});
