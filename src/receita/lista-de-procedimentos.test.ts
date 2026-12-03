import { describe, expect, it } from "vitest";
import { comLista, faixaDaPagina, lerLista, planilhaDeProcedimentos, totalDePaginas, type LinhaDeProcedimento } from "./lista-de-procedimentos";

describe("lerLista", () => {
  it("padrão: todos, página 1", () => {
    expect(lerLista({})).toEqual({ filtro: "todos", pagina: 1 });
  });
  it("lê o filtro e a página, e ignora valor inválido", () => {
    expect(lerLista({ glosa: "recuperado", pagina: "3" })).toEqual({ filtro: "recuperado", pagina: 3 });
    expect(lerLista({ glosa: "paciente", pagina: "-2" })).toEqual({ filtro: "todos", pagina: 1 });
    expect(lerLista({ pagina: "abc" })).toEqual({ filtro: "todos", pagina: 1 });
  });
});

describe("páginas", () => {
  it("50 por página, faixa inclusiva", () => {
    expect(faixaDaPagina(1)).toEqual({ de: 0, ate: 49 });
    expect(faixaDaPagina(3)).toEqual({ de: 100, ate: 149 });
    expect(totalDePaginas(0)).toBe(1);
    expect(totalDePaginas(50)).toBe(1);
    expect(totalDePaginas(51)).toBe(2);
  });
});

describe("comLista", () => {
  it("trocar o filtro volta à página 1 e mantém a seleção", () => {
    expect(comLista("mes=2026-11&aba=todas&pagina=4", { filtro: "glosa" })).toBe("mes=2026-11&aba=todas&glosa=glosa");
    expect(comLista("mes=2026-11&glosa=glosa", { filtro: "todos" })).toBe("mes=2026-11");
  });
  it("a página 1 não vai para o endereço", () => {
    expect(comLista("glosa=glosa", { pagina: 2 })).toBe("glosa=glosa&pagina=2");
    expect(comLista("glosa=glosa&pagina=2", { pagina: 1 })).toBe("glosa=glosa");
  });
});

describe("planilhaDeProcedimentos", () => {
  it("uma linha por procedimento, sem paciente, com valor e quantidade com vírgula", () => {
    const l: LinhaDeProcedimento = {
      id: 1, data: "2026-11-05", procedimento: "Endoscopia", profissional: "Dra. A", convenio: "Unimed", quantidade: "1.5",
      bruto: "450.005", glosa: "0", recuperado: "12.3", total_linhas: 1, total_bruto: "450.005", total_glosa: "0", total_recuperado: "12.3",
    };
    const p = planilhaDeProcedimentos([l]);
    expect(p.colunas.some((c) => /paciente/i.test(c))).toBe(false);
    expect(p.linhas).toEqual([["05/11/2026", "Endoscopia", "Dra. A", "Unimed", "1,5", "450,01", "0,00", "12,30"]]);
  });
});
