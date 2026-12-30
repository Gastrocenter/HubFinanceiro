import { describe, expect, it } from "vitest";
import { resumirConciliacao } from "./resumo";

describe("resumirConciliacao", () => {
  it("conta e soma por estado, com sinal, em centavos", () => {
    const r = resumirConciliacao([
      { valor: "100.10", estado: "conciliada" },
      { valor: "-30.05", estado: "conciliada" },
      { valor: "-12.5", estado: "pendente" },
      { valor: "7", estado: "pendente" },
      { valor: "-1.99", estado: "ignorada" },
    ]);
    expect(r).toEqual({
      linhas: 5,
      pendentes: 2,
      conciliadas: 2,
      ignoradas: 1,
      pendenteCentavos: -550n,
      conciliadoCentavos: 7005n,
    });
  });
});
