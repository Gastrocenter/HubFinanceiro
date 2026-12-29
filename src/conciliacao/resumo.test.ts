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
      percentual: 60,
    });
  });

  it("percentual arredonda para baixo: 2 de 3 é 66%, nunca 67% antes da hora", () => {
    const r = resumirConciliacao([
      { valor: "1", estado: "conciliada" },
      { valor: "1", estado: "ignorada" },
      { valor: "1", estado: "pendente" },
    ]);
    expect(r.percentual).toBe(66);
  });

  it("sem linhas, sem percentual", () => {
    expect(resumirConciliacao([]).percentual).toBeNull();
  });
});
