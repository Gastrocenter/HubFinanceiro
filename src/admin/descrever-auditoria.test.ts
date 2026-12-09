import { describe, expect, it } from "vitest";
import { quemFez, resumoDoEvento, rotuloDaAcao } from "./descrever-auditoria";

describe("rotuloDaAcao", () => {
  it("traduz a ação conhecida", () => {
    expect(rotuloDaAcao("login")).toBe("Entrou no Hub");
  });

  it("ação sem texto próprio vira frase legível, não o nome técnico", () => {
    expect(rotuloDaAcao("algo_novo_feito")).toBe("Algo novo feito");
  });
});

describe("resumoDoEvento", () => {
  it("objeto vazio ou ausente não mostra nada", () => {
    expect(resumoDoEvento({})).toBe("");
    expect(resumoDoEvento(null)).toBe("");
  });

  it("escreve campo e valor em português, sem JSON", () => {
    expect(resumoDoEvento({ novas: 0, resolvidas: 1 })).toBe("novas: 0 · resolvidas: 1");
  });

  it("nomeia o app e escreve a data como a clínica lê", () => {
    expect(resumoDoEvento({ app: "stella", de: "2026-01-01", ate: "2026-12-09" })).toBe(
      "app: Stella Central · de: 01/01/2026 · até: 09/12/2026",
    );
  });

  it("mostra antes e depois, inclusive objeto aninhado e vazio", () => {
    expect(resumoDoEvento({ antes: null, depois: "Imposto" })).toBe("antes: nenhum · depois: Imposto");
    expect(resumoDoEvento({ antes: { cnpj: null }, depois: { cnpj: "11248290000103" } })).toBe(
      "antes: cnpj: nenhum · depois: cnpj: 11248290000103",
    );
  });

  it("booleano vira sim ou não", () => {
    expect(resumoDoEvento({ eh_medico: false })).toBe("é médico: não");
  });
});

describe("quemFez", () => {
  const emails = new Map([["abc", "ana@clinica.com"]]);

  it("usa o e-mail, e distingue sistema de usuário removido", () => {
    expect(quemFez("abc", emails)).toBe("ana@clinica.com");
    expect(quemFez(null, emails)).toBe("Sistema");
    expect(quemFez("zzz", emails)).toBe("Usuário removido");
  });
});
