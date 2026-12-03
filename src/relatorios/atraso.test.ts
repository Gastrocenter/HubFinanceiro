import { describe, expect, it } from "vitest";
import { atrasoPorIdade } from "./atraso";

describe("atrasoPorIdade", () => {
  const hoje = "2026-12-03";
  const c = (vencimento: string, valor: string, natureza: "pagar" | "receber" = "pagar") => ({ natureza, vencimento, valor });
  const contas = [
    c("2026-12-02", "1"), // 1 dia
    c("2026-11-03", "2"), // 30 dias
    c("2026-11-02", "3"), // 31 dias
    c("2026-09-04", "4"), // 90 dias
    c("2026-09-03", "5.05"), // 91 dias
    c("2026-12-03", "999"), // vence hoje: não está vencida
    c("2026-01-01", "7", "receber"),
  ];

  it("põe cada conta na faixa certa, contando de hoje, e as faixas somam o vencido", () => {
    const f = atrasoPorIdade(contas, "pagar", hoje);
    expect(f.map((x) => [x.chave, x.contas, x.total])).toEqual([
      ["1-30", 2, "3"],
      ["31-60", 1, "3"],
      ["61-90", 1, "4"],
      ["90+", 1, "5.05"],
    ]);
  });

  it("cada faixa leva os meses dela, para os links da tela de contas", () => {
    const f = atrasoPorIdade(contas, "pagar", hoje);
    expect(f[0].meses).toEqual([
      { mes: "2026-12", contas: 1, total: "1" },
      { mes: "2026-11", contas: 1, total: "2" },
    ]);
    expect(atrasoPorIdade(contas, "receber", hoje)[3].total).toBe("7");
  });
});
