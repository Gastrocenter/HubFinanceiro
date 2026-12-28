import { describe, expect, it } from "vitest";
import { compararCodigos, doPlanoDaClinica, estadoDaCategoriaOmie, opcoesDeCategoriaOmie, sugerirCategoriasOmie } from "./de-para";

describe("opções de categoria do Omie (issues 25 e 58)", () => {
  it("separa por app o mesmo código com outro nome e ordena número a número", () => {
    const opcoes = opcoesDeCategoriaOmie([
      { app: "stella", codigo: "2.10.01", descricao: "Energia" },
      { app: "sabin", codigo: "1.05.85", descricao: "Receitas Consultas" },
      { app: "stella", codigo: "2.9.2", descricao: " " },
      { app: "stella", codigo: "1.05.85", descricao: "Receitas Colonoscopia" },
    ]);
    expect(opcoes).toEqual({
      stella: [
        { codigo: "1.05.85", descricao: "Receitas Colonoscopia" },
        { codigo: "2.9.2", descricao: "2.9.2" },
        { codigo: "2.10.01", descricao: "Energia" },
      ],
      sabin: [{ codigo: "1.05.85", descricao: "Receitas Consultas" }],
    });
  });

  it("compara códigos como números, não como texto", () => {
    expect(compararCodigos("2.9.1", "2.10.1")).toBeLessThan(0);
    expect(compararCodigos("2.01", "2.01.01")).toBeLessThan(0);
    expect(compararCodigos("1.01", "1.01")).toBe(0);
  });
});

describe("estado da ligação de um item num app", () => {
  const opcoes = [{ codigo: "2.10.01", descricao: "Energia" }];
  it("sem ligação, ligada e código que deixou de ser lançável", () => {
    expect(estadoDaCategoriaOmie(null, opcoes)).toEqual({ estado: "sem" });
    expect(estadoDaCategoriaOmie("2.10.01", opcoes)).toEqual({ estado: "ligada", opcao: opcoes[0] });
    expect(estadoDaCategoriaOmie("2.99", opcoes)).toEqual({ estado: "invalida", codigo: "2.99" });
  });
});

describe("sugestão pelo nome (issue 58)", () => {
  it("ignora acento, caixa, espaço e o sufixo da unidade", () => {
    const opcoes = [{ codigo: "2.10.80", descricao: "ENERGIA  Eletrica (SABIN)" }];
    expect(sugerirCategoriasOmie(["Energia Elétrica", "Água"], opcoes)).toEqual([
      { item: "Energia Elétrica", codigo: "2.10.80", descricao: "ENERGIA  Eletrica (SABIN)" },
    ]);
  });

  it("não sugere categoria que já vem no Omie nem nome repetido no plano", () => {
    const opcoes = [
      { codigo: "2.04.01", descricao: "Aluguel" },
      { codigo: "2.10.88", descricao: "Água (STELLA)" },
      { codigo: "2.23.88", descricao: "Água (SABIN)" },
    ];
    expect(sugerirCategoriasOmie(["Aluguel", "Água"], opcoes)).toEqual([]);
  });

  it("sabe quando o plano da clínica ainda não foi importado", () => {
    expect(doPlanoDaClinica([{ codigo: "1.04.01", descricao: "x" }, { codigo: "2.09.02", descricao: "y" }])).toEqual([]);
    expect(doPlanoDaClinica([{ codigo: "1.05.01", descricao: "x" }, { codigo: "2.10.02", descricao: "y" }])).toHaveLength(2);
  });
});
