import { describe, expect, it } from "vitest";
import { compararCodigos, estadoDaCategoriaOmie, opcoesDeCategoriaOmie } from "./de-para";

describe("opções de categoria do Omie (issue 25)", () => {
  it("junta o mesmo código dos dois apps e ordena número a número", () => {
    const opcoes = opcoesDeCategoriaOmie([
      { app: "stella", codigo: "2.10.01", descricao: "Energia" },
      { app: "sabin", codigo: "2.09.02", descricao: "Água" },
      { app: "stella", codigo: "2.09.02", descricao: "Água" },
      { app: "sabin", codigo: "2.10.01", descricao: " " },
    ]);
    expect(opcoes).toEqual([
      { codigo: "2.09.02", descricao: "Água", apps: ["sabin", "stella"] },
      { codigo: "2.10.01", descricao: "Energia", apps: ["sabin", "stella"] },
    ]);
  });

  it("compara códigos como números, não como texto", () => {
    expect(compararCodigos("2.9.1", "2.10.1")).toBeLessThan(0);
    expect(compararCodigos("2.01", "2.01.01")).toBeLessThan(0);
    expect(compararCodigos("1.01", "1.01")).toBe(0);
  });
});

describe("estado da ligação de um item", () => {
  const opcoes = opcoesDeCategoriaOmie([
    { app: "stella", codigo: "2.01.01", descricao: "Salários" },
    { app: "stella", codigo: "2.01.02", descricao: "FGTS" },
    { app: "sabin", codigo: "2.01.02", descricao: "FGTS" },
  ]);
  const apps = ["sabin", "stella"];

  it("sem ligação", () => {
    expect(estadoDaCategoriaOmie(null, opcoes, apps)).toEqual({ estado: "sem" });
  });

  it("ligada nos dois apps", () => {
    expect(estadoDaCategoriaOmie("2.01.02", opcoes, apps)).toMatchObject({ estado: "ligada", faltaEm: [] });
  });

  it("ligada a um código que só existe num app avisa o outro", () => {
    expect(estadoDaCategoriaOmie("2.01.01", opcoes, apps)).toMatchObject({ estado: "ligada", faltaEm: ["sabin"] });
  });

  it("código que deixou de ser lançável", () => {
    expect(estadoDaCategoriaOmie("2.99", opcoes, apps)).toEqual({ estado: "invalida", codigo: "2.99" });
  });
});
