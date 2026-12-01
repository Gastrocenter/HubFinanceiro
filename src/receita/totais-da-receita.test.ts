import { describe, expect, it } from "vitest";
import { totaisDaReceita } from "./totais-da-receita";

const linha = (agrupamento: string, nome: string, linhas: number, bruto: string, glosa: string, liquido: string) => ({
  agrupamento,
  nome,
  linhas,
  bruto,
  glosa,
  liquido,
});

describe("totaisDaReceita", () => {
  it("lê o total e o líquido de cada unidade do resumo_receita", () => {
    const t = totaisDaReceita("2026-10", [
      linha("total", "Total", 30, "600.10", "33.235", "566.865"),
      linha("unidade", "Stella Central", 20, "400", "29.333", "370.667"),
      linha("unidade", "Albert Sabin", 8, "160", "2.815", "157.185"),
      linha("unidade", "Sem unidade", 2, "40.10", "1.087", "39.013"),
      linha("profissional", "Dra. A", 30, "600.10", "33.235", "566.865"),
    ]);
    expect(t).toEqual({
      mes: "2026-10",
      bruto: "600.10",
      glosa: "33.235",
      liquido: "566.865",
      procedimentos: 30,
      porUnidade: { stella: "370.667", sabin: "157.185", semUnidade: "39.013" },
    });
  });

  it("unidade sem procedimento no mês fica em zero, e mês vazio zera tudo", () => {
    expect(totaisDaReceita("2026-10", [linha("total", "Total", 3, "90", "0", "90"), linha("unidade", "Albert Sabin", 3, "90", "0", "90")]).porUnidade).toEqual({
      stella: "0",
      sabin: "90",
      semUnidade: "0",
    });
    expect(totaisDaReceita("2026-09", [])).toEqual({
      mes: "2026-09",
      bruto: "0",
      glosa: "0",
      liquido: "0",
      procedimentos: 0,
      porUnidade: { stella: "0", sabin: "0", semUnidade: "0" },
    });
  });
});
