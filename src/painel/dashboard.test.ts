import { describe, expect, it } from "vitest";
import type { CategoriaRealizada } from "@/contas/cascata";
import { despesasComOutras, janelaDoGrafico, producaoPorProfissional, saudacao, type LinhaDeProfissional } from "./dashboard";

describe("saudacao", () => {
  it("bom dia até 11h, boa tarde até 17h, boa noite no resto", () => {
    expect(saudacao(0)).toBe("Boa noite");
    expect(saudacao(5)).toBe("Bom dia");
    expect(saudacao(11)).toBe("Bom dia");
    expect(saudacao(12)).toBe("Boa tarde");
    expect(saudacao(17)).toBe("Boa tarde");
    expect(saudacao(18)).toBe("Boa noite");
  });
});

describe("janelaDoGrafico", () => {
  it("termina no mês escolhido, mesmo de mais de um ano atrás", () => {
    expect(janelaDoGrafico("2025-03", "2026-12", 3)).toEqual(["2025-01", "2025-02", "2025-03"]);
  });

  it("mês futuro para no corrente", () => {
    expect(janelaDoGrafico("2027-02", "2026-12", 2)).toEqual(["2026-11", "2026-12"]);
  });
});

const categoria = (slug: string, total: string, contas = 1): CategoriaRealizada => ({
  natureza: "pagar",
  categoria: slug,
  categoriaSlug: slug,
  abaixoDaLinha: false,
  contas,
  total,
});

describe("despesasComOutras", () => {
  it("o resto vira Outras, somado exato, e maiores + outras = todas", () => {
    const r = despesasComOutras([categoria("a", "10.005", 2), categoria("b", "5"), categoria("c", "0.10", 3), categoria("d", "0.005")], 2);
    expect(r.maiores.map((c) => c.categoriaSlug)).toEqual(["a", "b"]);
    expect(r.outras).toEqual({ categorias: 2, contas: 4, total: "0.105" });
  });

  it("sem resto, sem Outras", () => {
    expect(despesasComOutras([categoria("a", "1")], 5).outras).toBeNull();
  });
});

const profissional = (nome: string, bruto: string | null, id: number | null = 1, linhas = 1): LinhaDeProfissional => ({
  id,
  nome,
  linhas,
  bruto,
  glosa: "1",
  liquido: bruto,
});

describe("producaoPorProfissional", () => {
  it("ordena pelo bruto, desempata pelo nome e soma o resto", () => {
    const r = producaoPorProfissional(
      [profissional("Bia", "100"), profissional("Ana", "100"), profissional("Caio", "300"), profissional("Davi", "0.50", null, 4), profissional("Eva", null, 5, 2)],
      3,
    );
    expect(r.maiores.map((l) => l.nome)).toEqual(["Caio", "Ana", "Bia"]);
    expect(r.outros).toEqual({ profissionais: 2, procedimentos: 6, bruto: "0.5", glosa: "2", liquido: "0.5" });
  });

  it("todos cabem: sem outros", () => {
    expect(producaoPorProfissional([profissional("Ana", "1")], 8).outros).toBeNull();
  });
});
