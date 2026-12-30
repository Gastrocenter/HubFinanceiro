import { describe, expect, it } from "vitest";
import { formatarCentavos, formatarReais, formatarReaisCompacto } from "./formatar-reais";

describe("formatarReais", () => {
  it("formata no padrão brasileiro com milhar e centavos", () => {
    expect(formatarReais("566865.90")).toBe("R$ 566.865,90");
    expect(formatarReais("1234.5")).toBe("R$ 1.234,50");
    expect(formatarReais("0")).toBe("R$ 0,00");
    expect(formatarReais("1000000")).toBe("R$ 1.000.000,00");
  });

  it("arredonda meio para cima (D-D), a partir do texto exato, sem ponto flutuante", () => {
    expect(formatarReais("0.005")).toBe("R$ 0,01");
    expect(formatarReais("0.0049999999")).toBe("R$ 0,00");
    expect(formatarReais("123.45678901234567")).toBe("R$ 123,46");
    expect(formatarReais("1.015")).toBe("R$ 1,02"); // em float, 1.015 vira 1.01
    expect(formatarReais("-12.3456")).toBe("-R$ 12,35");
  });

  it("valor não informado aparece como traço", () => {
    expect(formatarReais(null)).toBe("—");
  });
});

describe("formatarCentavos", () => {
  it("formata centavos inteiros (total de títulos já arredondados) sem arredondar de novo", () => {
    expect(formatarCentavos("17649")).toBe("R$ 176,49");
    expect(formatarCentavos("5")).toBe("R$ 0,05");
    expect(formatarCentavos("-123456789")).toBe("-R$ 1.234.567,89");
  });
});

describe("formatarReaisCompacto", () => {
  it("abrevia mil e milhão com uma casa, arredondando meio para cima em bigint", () => {
    expect(formatarReaisCompacto("236517.52")).toBe("R$ 236,5 mil");
    expect(formatarReaisCompacto("1000")).toBe("R$ 1 mil");
    expect(formatarReaisCompacto("1250")).toBe("R$ 1,3 mil");
    expect(formatarReaisCompacto("999.99")).toBe("R$ 999,99");
    expect(formatarReaisCompacto("1000000")).toBe("R$ 1 mi");
    expect(formatarReaisCompacto("1250000")).toBe("R$ 1,3 mi");
    expect(formatarReaisCompacto("999949.99")).toBe("R$ 999,9 mil");
    expect(formatarReaisCompacto("999950")).toBe("R$ 1 mi");
  });

  it("mantém o formato normal abaixo de mil e o traço quando não há valor", () => {
    expect(formatarReaisCompacto("0")).toBe("R$ 0,00");
    expect(formatarReaisCompacto("987.65")).toBe("R$ 987,65");
    expect(formatarReaisCompacto(null)).toBe("—");
  });
});
