import { describe, expect, it } from "vitest";
import { cnpjValido, cpfValido, documentoParaMostrar, formatarDocumento, normalizarDocumento, validarRecebedor } from "./documento";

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
    expect(normalizarDocumento(" 12.abc.345/01de-35 ")).toBe("12ABC34501DE35");
    expect(formatarDocumento("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
  });
});

describe("CPF (issue 47)", () => {
  it("confere os dois dígitos, como cpf_valido no banco", () => {
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(cpfValido("52998224735")).toBe(false);
    expect(cpfValido("11111111111")).toBe(false);
    expect(cpfValido("5299822472")).toBe(false);
  });

  it("formata, inclusive com zero à esquerda", () => {
    expect(formatarDocumento("01234567890")).toBe("012.345.678-90");
  });
});

describe("validarRecebedor", () => {
  it("os dois vazios apagam", () => {
    expect(validarRecebedor({ documento: " ", nome: "" })).toEqual({ ok: true, documento: null, nome: null });
  });

  it("guarda o CNPJ ou o CPF normalizado e o nome sem espaço sobrando", () => {
    expect(validarRecebedor({ documento: "11.222.333/0001-81", nome: "  Clínica   Teste Ltda " })).toEqual({
      ok: true,
      documento: "11222333000181",
      nome: "Clínica Teste Ltda",
    });
    expect(validarRecebedor({ documento: "529.982.247-25", nome: "Dra. Teste" })).toEqual({
      ok: true,
      documento: "52998224725",
      nome: "Dra. Teste",
    });
  });

  it("explica o que falta ou está errado", () => {
    const erro = (documento: string, nome: string) => {
      const r = validarRecebedor({ documento, nome });
      return r.ok ? null : r.erro;
    };
    expect(erro("11222333000181", "")).toBe("Escreva a razão social ou o nome completo.");
    expect(erro("", "X")).toBe("Escreva o CNPJ ou o CPF.");
    expect(erro("11222333000182", "X")).toBe("CNPJ inválido: confira os dígitos.");
    expect(erro("52998224724", "X")).toBe("CPF inválido: confira os dígitos.");
    expect(erro("5299822472", "X")).toBe("O CNPJ tem 14 caracteres e o CPF, 11.");
    expect(erro("11222333000181", "x".repeat(61))).toMatch(/até 60/);
  });
});

describe("documento no extrato do médico (issue 49)", () => {
  it("mostra o CNPJ inteiro e o CPF mascarado, como cpf_mascarado no banco", () => {
    expect(documentoParaMostrar("11222333000181")).toBe("11.222.333/0001-81");
    expect(documentoParaMostrar("52998224725")).toBe("***.982.247-**");
  });
});
