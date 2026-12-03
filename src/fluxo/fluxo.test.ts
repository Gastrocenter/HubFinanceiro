import { describe, expect, it } from "vitest";
import { lerModo, montarFluxo, periodoDoFluxo, planilhaDoFluxo, type LinhaDoFluxo } from "./fluxo";

const l = (x: Partial<LinhaDoFluxo>): LinhaDoFluxo => ({
  classe: "realizado", dia: "2026-11-02", natureza: "receber", abaixo_da_linha: false, contas: 1, total: "0", ...x,
});

describe("período", () => {
  it("diário é o mês; mensal são 12 meses até o escolhido e 3 à frente", () => {
    expect(periodoDoFluxo("2026-11", "diario")).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(periodoDoFluxo("2026-11", "mensal")).toEqual({ de: "2025-12-01", ate: "2027-02-28" });
    expect(lerModo({ modo: "mensal" })).toBe("mensal");
    expect(lerModo({ modo: "x" })).toBe("diario");
  });
});

describe("montarFluxo", () => {
  const linhas = [
    l({ dia: "2026-11-02", total: "100.10" }),
    l({ dia: "2026-11-02", natureza: "pagar", total: "40" }),
    l({ dia: "2026-11-03", natureza: "pagar", total: "0.10" }),
    l({ classe: "projetado", dia: "2026-11-30", total: "50" }),
    l({ classe: "vencido", dia: null, natureza: "pagar", contas: 3, total: "999" }),
    l({ dia: "2026-11-02", natureza: "pagar", abaixo_da_linha: true, total: "5000" }),
  ];

  it("diário: um ponto por dia, acumulado desde zero, sem o vencido nem o abaixo da linha", () => {
    const f = montarFluxo(linhas, "diario", { de: "2026-11-01", ate: "2026-11-30" });
    expect(f.pontos).toHaveLength(30);
    expect(f.pontos[0]).toMatchObject({ chave: "2026-11-01", resultado: "0", acumulado: "0" });
    expect(f.pontos[1]).toMatchObject({ resultado: "60.1", acumulado: "60.1" });
    expect(f.pontos[2]).toMatchObject({ resultado: "-0.1", acumulado: "60" });
    expect(f.pontos[29]).toMatchObject({ projetado: { entradas: "50", saidas: "0", resultado: "50" }, acumulado: "110" });
    expect(f.realizado).toEqual({ entradas: "100.1", saidas: "40.1", resultado: "60" });
    expect(f.vencido).toEqual({ entradas: "0", saidas: "999", resultado: "-999", contas: 3 });
    expect(f.abaixoDaLinha.saidas).toBe("5000");
  });

  it("mensal: os dias somam no mês", () => {
    const f = montarFluxo(linhas, "mensal", { de: "2026-10-01", ate: "2026-12-31" });
    expect(f.pontos.map((p) => p.chave)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(f.pontos[1]).toMatchObject({ resultado: "110", acumulado: "110" });
    expect(f.pontos[2].acumulado).toBe("110");
  });

  it("a planilha tem uma linha por ponto", () => {
    const p = planilhaDoFluxo(montarFluxo(linhas, "mensal", { de: "2026-11-01", ate: "2026-11-30" }), "mensal");
    expect(p.linhas).toHaveLength(1);
    expect(p.linhas[0].slice(1)).toEqual(["100,10", "40,10", "50,00", "0,00", "110,00", "110,00"]);
  });
});
