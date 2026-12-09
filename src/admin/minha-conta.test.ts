import { describe, expect, it } from "vitest";
import { validarTrocaDeSenha } from "./minha-conta";

describe("validarTrocaDeSenha", () => {
  it("aceita senha nova com 8 caracteres ou mais, confirmada e diferente da atual", () => {
    expect(validarTrocaDeSenha({ atual: "antiga123", nova: "nova12345", confirmacao: "nova12345" })).toEqual({
      ok: true,
      atual: "antiga123",
      nova: "nova12345",
    });
  });

  it("sem a senha atual não passa", () => {
    expect(validarTrocaDeSenha({ atual: "", nova: "nova12345", confirmacao: "nova12345" })).toEqual({
      ok: false,
      erro: "Escreva a sua senha atual.",
    });
  });

  it("senha nova curta não passa", () => {
    expect(validarTrocaDeSenha({ atual: "antiga123", nova: "curta", confirmacao: "curta" }).ok).toBe(false);
  });

  it("confirmação diferente não passa", () => {
    expect(validarTrocaDeSenha({ atual: "antiga123", nova: "nova12345", confirmacao: "nova12346" })).toEqual({
      ok: false,
      erro: "As duas senhas novas não são iguais.",
    });
  });

  it("nova igual à atual não passa", () => {
    expect(validarTrocaDeSenha({ atual: "mesma1234", nova: "mesma1234", confirmacao: "mesma1234" })).toEqual({
      ok: false,
      erro: "A nova senha é igual à atual.",
    });
  });
});
