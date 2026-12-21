import { describe, expect, it } from "vitest";
import { estadoDaContaNoOmie, lerFiltroDoOmie, passaNoFiltro, podeIrAoOmie, rotuloDoEstado } from "./estado-da-conta";

describe("estadoDaContaNoOmie", () => {
  it("conta do ProDoctor pronta nasce aprovada", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "stella" });
    expect(e).toEqual({ estado: "aprovada", app: "stella" });
    expect(rotuloDoEstado(e)).toBe("Aprovada");
    expect(podeIrAoOmie(e)).toBe(true);
  });

  it("bloqueada leva o que falta na linha", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["categoria", "cliente"] });
    expect(e).toEqual({ estado: "bloqueada", motivo: "Falta categoria do Omie e fornecedor ou cliente" });
    expect(podeIrAoOmie(e)).toBe(false);
  });

  it("o último envio com erro mostra a mensagem e pode ir de novo", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "sabin" }, { chave: "PD-1", estado: "pendente", erro: "Cliente não encontrado" });
    expect(e).toEqual({ estado: "erro", app: "sabin", erro: "Cliente não encontrado" });
    expect(podeIrAoOmie(e)).toBe(true);
  });

  it("enquanto falta algo, o erro antigo não importa: a conta está bloqueada", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["unidade"] }, { chave: "PD-1", estado: "pendente", erro: "x" });
    expect(e.estado).toBe("bloqueada");
  });

  it("enviada traz a chave do título", () => {
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, { chave: "PD-9", estado: "enviado", erro: null })).toEqual({
      estado: "enviada",
      chave: "PD-9",
      pagoEm: null,
    });
    expect(rotuloDoEstado({ estado: "enviada", chave: null, pagoEm: null })).toBe("No Omie");
  });

  it("enviada e paga no Omie traz a data da baixa (issue 28)", () => {
    const envio = { chave: "PD-9", estado: "enviado" as const, erro: null, pagoEm: "2027-01-25" };
    const e = estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, envio);
    expect(e).toEqual({ estado: "enviada", chave: "PD-9", pagoEm: "2027-01-25" });
    expect(rotuloDoEstado(e)).toBe("Pago no Omie");
  });

  it("enviada com a pendência aberta mudou no ProDoctor", () => {
    const envio = { chave: "PD-9", estado: "enviado" as const, erro: null };
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, envio, true)).toEqual({ estado: "mudou", app: "stella", chave: "PD-9" });
    expect(rotuloDoEstado({ estado: "mudou", app: "stella", chave: "PD-9" })).toBe("Mudou no ProDoctor");
    // Sem o envio não há chave para cancelar: fica como enviada.
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, undefined, true).estado).toBe("enviada");
  });

  it("título cancelado volta a ser só a prontidão", () => {
    expect(estadoDaContaNoOmie({ estado: "pronta", app: "stella" }, { chave: "PD-2", estado: "cancelado", erro: null }).estado).toBe(
      "aprovada",
    );
  });

  it("fora e desconhecida não vão ao Omie", () => {
    expect(podeIrAoOmie(estadoDaContaNoOmie({ estado: "fora" }))).toBe(false);
    expect(rotuloDoEstado(estadoDaContaNoOmie({ estado: "desconhecida" }))).toBe("—");
  });
});

describe("filtro do Omie", () => {
  it("lê só os quatro valores do endereço", () => {
    expect(lerFiltroDoOmie("aprovada")).toBe("aprovada");
    expect(lerFiltroDoOmie("prontas")).toBeNull();
    expect(lerFiltroDoOmie(undefined)).toBeNull();
  });

  it("sem filtro passa tudo; com filtro, só o estado", () => {
    const aprovada = estadoDaContaNoOmie({ estado: "pronta", app: "stella" });
    expect(passaNoFiltro(aprovada, null)).toBe(true);
    expect(passaNoFiltro(aprovada, "aprovada")).toBe(true);
    expect(passaNoFiltro(aprovada, "bloqueada")).toBe(false);
  });
});
