import { describe, expect, it } from "vitest";
import { avisosDoMenu } from "./avisos-do-menu";

describe("avisosDoMenu", () => {
  it("põe o número na tela dona, no singular e no plural", () => {
    expect(avisosDoMenu({ pagarVencidas: 613, receberVencidas: 1, aConciliar: 2, pendencias: 1 })).toEqual({
      "/contas/pagar": { texto: "613", descricao: "613 contas vencidas" },
      "/contas/receber": { texto: "1", descricao: "1 conta vencida" },
      "/conciliacao": { texto: "2", descricao: "2 movimentos a conciliar" },
      "/conferencia": { texto: "1", descricao: "1 pendência aberta" },
      "/configuracoes": { texto: "1", descricao: "1 pendência aberta na Conferência" },
    });
  });

  it("zero e contagem que falhou não aparecem", () => {
    expect(avisosDoMenu({ pagarVencidas: 0, receberVencidas: null, aConciliar: 0, pendencias: null })).toEqual({});
  });

  it("acima de 999 encurta o número e mantém o exato na descrição", () => {
    expect(avisosDoMenu({ pagarVencidas: 1200, receberVencidas: 999, aConciliar: null, pendencias: null })).toEqual({
      "/contas/pagar": { texto: "999+", descricao: "1200 contas vencidas" },
      "/contas/receber": { texto: "999", descricao: "999 contas vencidas" },
    });
  });
});
