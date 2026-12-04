import { describe, expect, it } from "vitest";
import { cnpjValido, formatarCnpj, normalizarCnpj, validarPj } from "./cnpj";

describe("CNPJ (issue 25)", () => {
  it("aceita o numérico e o alfanumérico, como cnpj_valido no banco", () => {
    expect(cnpjValido("11222333000181")).toBe(true);
    // Exemplo da Receita para o CNPJ alfanumérico.
    expect(cnpjValido("12ABC34501DE35")).toBe(true);
  });

  it("recusa dígito errado, repetido, tamanho errado e minúscula", () => {
    expect(cnpjValido("11222333000182")).toBe(false);
    expect(cnpjValido("12ABC34501DE36")).toBe(false);
    expect(cnpjValido("00000000000000")).toBe(false);
    expect(cnpjValido("1122233300018")).toBe(false);
    expect(cnpjValido("12abc34501de35")).toBe(false);
    expect(cnpjValido("12ABC34501DEA5")).toBe(false);
  });

  it("normaliza a pontuação e formata de volta", () => {
    expect(normalizarCnpj(" 12.abc.345/01de-35 ")).toBe("12ABC34501DE35");
    expect(formatarCnpj("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
    expect(formatarCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});

describe("validarPj", () => {
  it("os dois vazios apagam o PJ", () => {
    expect(validarPj({ cnpj: " ", razaoSocial: "" })).toEqual({ ok: true, cnpj: null, razaoSocial: null });
  });

  it("guarda o CNPJ normalizado e a razão social sem espaço sobrando", () => {
    expect(validarPj({ cnpj: "11.222.333/0001-81", razaoSocial: "  Clínica   Teste Ltda " })).toEqual({
      ok: true,
      cnpj: "11222333000181",
      razaoSocial: "Clínica Teste Ltda",
    });
  });

  it("explica o que falta ou está errado", () => {
    expect(validarPj({ cnpj: "11222333000181", razaoSocial: "" })).toEqual({ ok: false, erro: "Escreva a razão social." });
    expect(validarPj({ cnpj: "", razaoSocial: "X" })).toEqual({ ok: false, erro: "Escreva o CNPJ." });
    expect(validarPj({ cnpj: "11222333000182", razaoSocial: "X" })).toEqual({ ok: false, erro: "CNPJ inválido: confira os dígitos." });
    expect(validarPj({ cnpj: "11222333000181", razaoSocial: "x".repeat(61) }).ok).toBe(false);
  });
});
