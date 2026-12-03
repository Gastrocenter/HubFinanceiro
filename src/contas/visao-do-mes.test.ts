import { describe, expect, it } from "vitest";
import { lerFiltros, type FiltrosDeContas } from "./filtros";
import { filtroDoBloco, linkDaConta, linkDaPilula, linkDoBloco, pilulaAtiva, situacaoDaLinha, vencidosPorMes } from "./visao-do-mes";

const hoje = "2026-11-26";
const comFiltrosLigados: FiltrosDeContas = {
  ...lerFiltros({}, hoje),
  aba: "todas",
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
    });
  });

  it("noutro mês, a comparação passa a ser o mês anterior a ele", () => {
    const f = filtroDoBloco(comFiltrosLigados, ["efetivada"], "2026-08");
    expect(f).toMatchObject({ mes: "2026-08", comparar: "2026-07", de: "2026-08-01", ate: "2026-08-31" });
  });

  it("o link abre a tabela com esse filtro no endereço", () => {
    const q = busca(linkDoBloco("/contas/pagar", filtroDoBloco(comFiltrosLigados, ["aberta"]), hoje));
    expect(q.getAll("situacao")).toEqual(["aberta"]);
    expect(q.get("aba")).toBe("todas");
    expect(q.has("de") || q.has("categoria") || q.has("fornecedor") || q.has("data")).toBe(false);
  });
});

describe("pílulas", () => {
  it("reconhece cada pílula pela situação e nenhuma quando a combinação não é de pílula", () => {
    expect(pilulaAtiva([])).toBe("todos");
    expect(pilulaAtiva(["aberta"])).toBe("a-vencer");
    expect(pilulaAtiva(["vencida"])).toBe("vencidos");
    expect(pilulaAtiva(["efetivada"])).toBe("efetivados");
    expect(pilulaAtiva(["aberta", "vencida"])).toBeNull();
  });

  it("troca só a situação e mantém os outros filtros", () => {
    const q = busca(linkDaPilula("/contas/receber", comFiltrosLigados, "vencidos", hoje));
    expect(q.getAll("situacao")).toEqual(["vencida"]);
    expect(q.get("fornecedor")).toBe("Cemig");
    expect(q.getAll("categoria")).toEqual(["aluguel"]);
    expect(q.get("de")).toBe("2026-11-10");
  });

  it("Todos tira o filtro de situação", () => {
    expect(busca(linkDaPilula("/contas/receber", comFiltrosLigados, "todos", hoje)).has("situacao")).toBe(false);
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
