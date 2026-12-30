import { describe, expect, it } from "vitest";
import { chaveDaForma, opcoesDeForma, pedePixOuConta, rotuloDaForma, SEM_FORMA } from "./forma";

describe("forma de pagamento da conta", () => {
  it("vazia vira 'Não informada', e PIX aparece como Pix", () => {
    expect([null, "", "  "].map(chaveDaForma)).toEqual([SEM_FORMA, SEM_FORMA, SEM_FORMA]);
    expect(rotuloDaForma(chaveDaForma(" PIX "))).toBe("Pix");
    expect(rotuloDaForma(SEM_FORMA)).toBe("Não informada");
  });

  it("só Pix, DOC/TED e a não informada pedem o Pix ou a conta do fornecedor", () => {
    expect(["PIX", "DOC/TED", SEM_FORMA].every(pedePixOuConta)).toBe(true);
    expect(["Boleto Bancário", "Débito Automático", "Cartão de Crédito", "Cartão de Débito", "Dinheiro"].some(pedePixOuConta)).toBe(false);
  });

  it("as opções vêm da mais usada para a menos, e a marcada fica mesmo sem conta", () => {
    expect(opcoesDeForma(["PIX", "Boleto Bancário", "Boleto Bancário"], ["Dinheiro"])).toEqual([
      { valor: "Boleto Bancário", rotulo: "Boleto Bancário · 2" },
      { valor: "PIX", rotulo: "Pix · 1" },
      { valor: "Dinheiro", rotulo: "Dinheiro · 0" },
    ]);
  });
});
