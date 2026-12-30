import { describe, expect, it } from "vitest";
import { chavePixParaOmie, lerFavorecido, pagamentoDoTitulo, semDadosBancarios } from "./favorecido";

describe("favorecido: o Pix ou a conta do fornecedor no título do Omie", () => {
  it("arruma só a chave com máscara clara", () => {
    expect(chavePixParaOmie(" 12.345.678/0001-90 ")).toBe("12345678000190");
    expect(chavePixParaOmie("123.456.789-09")).toBe("12345678909");
    expect(chavePixParaOmie("(32) 99999-1234")).toBe("+5532999991234");
    expect(chavePixParaOmie("financeiro@exemplo.com")).toBe("financeiro@exemplo.com");
    expect(chavePixParaOmie("7d9f0335-8dcc-4054-9bf9-0dbd61d36906")).toBe("7d9f0335-8dcc-4054-9bf9-0dbd61d36906");
    expect(chavePixParaOmie("32999991234")).toBe("32999991234");
  });

  it("Pix e conta viram transferência, cada um com a sua finalidade", () => {
    expect(pagamentoDoTitulo({ forma: "pix", chave: "a@b.com" })).toEqual({
      codigo_forma_pagamento: "TRA",
      finalidade_transferencia: "01.3",
      pix_qrcode: "a@b.com",
    });
    expect(pagamentoDoTitulo({ forma: "conta", banco: "001", agencia: "1234", conta: "5678-9", documento: "1", nome: "N".repeat(80) })).toMatchObject({
      finalidade_transferencia: "01",
      banco_transferencia: "001",
      conta_corrente_transferencia: "5678-9",
      nome_transferencia: "N".repeat(60),
    });
  });

  it("recusa dado incompleto em vez de mandar pela metade", () => {
    expect(lerFavorecido(null)).toBeNull();
    expect(lerFavorecido({ forma: "pix", chave: "a@b.com" })).toEqual({ forma: "pix", chave: "a@b.com" });
    expect(() => lerFavorecido({ forma: "conta", banco: "001" })).toThrow("incompletos");
    expect(() => lerFavorecido({ forma: "outra" })).toThrow("incompletos");
  });

  it("o que fica guardado no Hub não tem Pix nem conta", () => {
    const guardado = semDadosBancarios({ valor: 1, cnab_integracao_bancaria: pagamentoDoTitulo({ forma: "pix", chave: "a@b.com" }) });
    expect(JSON.stringify(guardado)).not.toContain("a@b.com");
    expect(guardado).toMatchObject({ valor: 1, cnab_integracao_bancaria: { codigo_forma_pagamento: "TRA" } });
    expect(semDadosBancarios(null)).toBeNull();
  });
});
