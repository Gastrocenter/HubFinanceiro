import { describe, expect, it } from "vitest";
import {
  ERRO_GENERICO_DO_ASSISTENTE,
  mensagemDeErroDoAssistente,
  ehLinkInterno,
} from "./texto-do-assistente";

describe("ehLinkInterno", () => {
  it("só aceita caminho dentro do Hub", () => {
    expect(ehLinkInterno("/contas/pagar")).toBe(true);
    expect(ehLinkInterno("/conferencia?categoria=glosa")).toBe(true);
    expect(ehLinkInterno("https://exemplo.com")).toBe(false);
    expect(ehLinkInterno("//exemplo.com")).toBe(false);
    expect(ehLinkInterno("javascript:alert(1)")).toBe(false);
    expect(ehLinkInterno("relativo")).toBe(false);
    expect(ehLinkInterno("/\\exemplo.com")).toBe(false);
  });
});

describe("mensagemDeErroDoAssistente", () => {
  it("mostra o motivo que a rota mandou", () => {
    expect(mensagemDeErroDoAssistente('{"erro":"Limite de 30 perguntas por hora. Tente de novo mais tarde."}')).toBe(
      "Limite de 30 perguntas por hora. Tente de novo mais tarde.",
    );
  });

  it("cai na frase genérica para texto que não é da rota", () => {
    expect(mensagemDeErroDoAssistente(undefined)).toBe(ERRO_GENERICO_DO_ASSISTENTE);
    expect(mensagemDeErroDoAssistente("Failed to fetch")).toBe(ERRO_GENERICO_DO_ASSISTENTE);
    expect(mensagemDeErroDoAssistente('{"error":{"type":"overloaded_error"}}')).toBe(ERRO_GENERICO_DO_ASSISTENTE);
    expect(mensagemDeErroDoAssistente('{"erro":42}')).toBe(ERRO_GENERICO_DO_ASSISTENTE);
    expect(mensagemDeErroDoAssistente(JSON.stringify({ erro: "x".repeat(201) }))).toBe(ERRO_GENERICO_DO_ASSISTENTE);
  });
});
