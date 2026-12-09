import { describe, expect, it } from "vitest";
import { nomeDaEmpresa } from "./nome-da-empresa";

describe("nomeDaEmpresa", () => {
  it("troca o código do ProDoctor e o do Omie pelo nome da unidade", () => {
    expect(nomeDaEmpresa("STELLA_CENTRAL")).toBe("Stella Central");
    expect(nomeDaEmpresa("stella")).toBe("Stella Central");
    expect(nomeDaEmpresa("sabin")).toBe("Sabin");
  });

  it("empresa nova aparece com o código, não some", () => {
    expect(nomeDaEmpresa("OUTRA")).toBe("OUTRA");
  });
});
