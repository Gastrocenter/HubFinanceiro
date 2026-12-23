import { describe, expect, it } from "vitest";
import { ehFerramenta, FERRAMENTAS, ferramentasPara, podeUsarFerramenta } from "./assistente";

describe("ferramentasPara", () => {
  it("admin, financeiro e aprovador recebem todas as ferramentas de leitura", () => {
    for (const perfil of ["admin", "financeiro", "aprovador"] as const) {
      expect(ferramentasPara([perfil]), perfil).toEqual([...FERRAMENTAS]);
    }
  });

  it("restrito não recebe nenhuma: o assistente não teria o que responder", () => {
    expect(ferramentasPara(["restrito"])).toEqual([]);
    expect(podeUsarFerramenta(["restrito"], "onde_ir")).toBe(false);
  });

  it("sem perfil, nenhuma ferramenta", () => {
    expect(ferramentasPara([])).toEqual([]);
  });

  it("o nome vindo do modelo só vira ferramenta se estiver na lista", () => {
    expect(ehFerramenta("contas_em_aberto")).toBe(true);
    expect(ehFerramenta("pagar_conta")).toBe(false);
    expect(ehFerramenta("")).toBe(false);
  });
});
