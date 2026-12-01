import { describe, expect, it } from "vitest";
import { mesesAte, montarEntradasESaidas } from "./entradas-e-saidas";

describe("mesesAte", () => {
  it("os 12 meses até o mês dado, do mais velho ao mais novo, atravessando o ano", () => {
    expect(mesesAte("2026-02", 12)).toEqual([
      "2025-03", "2025-04", "2025-05", "2025-06", "2025-07", "2025-08",
      "2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02",
    ]);
  });
});

describe("montarEntradasESaidas (issue 17)", () => {
  const linhas = [
    { mes: "2026-10", unidade: "stella", natureza: "receber", total: "1000.10" },
    { mes: "2026-10", unidade: "sabin", natureza: "receber", total: "200" },
    { mes: "2026-10", unidade: "stella", natureza: "pagar", total: "400.05" },
    { mes: "2026-10", unidade: "caixa", natureza: "pagar", total: "1" },
    { mes: "2026-11", unidade: "sabin", natureza: "pagar", total: "50" },
  ] as const;

  it("um ponto por mês, com entradas, saídas e o resultado, inclusive os meses sem contas", () => {
    const pontos = montarEntradasESaidas(linhas, ["2026-09", "2026-10", "2026-11"]);
    expect(pontos.map((p) => [p.mes, p.entradas, p.saidas, p.resultado])).toEqual([
      ["2026-09", "0", "0", "0"],
      ["2026-10", "1200.1", "401.05", "799.05"],
      ["2026-11", "0", "50", "-50"],
    ]);
  });

  it("por unidade: Stella, Sabin e o que não é de nenhuma (raiz fora de 1, 2 e 3) somam o total", () => {
    const [, outubro] = montarEntradasESaidas(linhas, ["2026-09", "2026-10"]);
    expect(outubro.porUnidade).toEqual({
      stella: { entradas: "1000.1", saidas: "400.05" },
      sabin: { entradas: "200", saidas: "0" },
      caixa: { entradas: "0", saidas: "1" },
    });
  });

  it("mês fora da lista não entra", () => {
    expect(montarEntradasESaidas(linhas, ["2026-11"])[0].saidas).toBe("50");
  });
});
