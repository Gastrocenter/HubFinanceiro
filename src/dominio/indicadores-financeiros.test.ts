import { describe, expect, it } from "vitest";
import {
  coberturaDoEquilibrio,
  dividir,
  montarIndicadores,
  percentual,
  prazoMedio,
  type BaseDoMes,
} from "./indicadores-financeiros";

const base = (over: Partial<BaseDoMes> = {}): BaseDoMes => ({
  mes: "2026-11",
  bruto: "600000.00",
  glosa: "60000.00",
  liquido: "540000.00",
  procedimentos: 2700,
  repasse: "270000.00",
  custos: "450000.00",
  prazos: null,
  profissionaisAtivos: 27,
  ...over,
});

describe("dividir", () => {
  it("arredonda meio para longe do zero, nos dois sentidos", () => {
    expect(dividir(5n, 2n)).toBe(3n);
    expect(dividir(-5n, 2n)).toBe(-3n);
    expect(dividir(4n, 2n)).toBe(2n);
  });

  it("recusa divisor zero em vez de devolver infinito", () => {
    expect(() => dividir(1n, 0n)).toThrow("divisão por zero");
  });
});

describe("percentual", () => {
  it("mostra uma casa com vírgula e a fração da barra", () => {
    const p = percentual(1234n, 10000n);
    expect(p).toEqual({ texto: "12,3%", fracao: 0.123, sentido: 1 });
  });

  it("negativo usa o menos tipográfico e não perde o sentido", () => {
    expect(percentual(-500n, 10000n)).toEqual({ texto: "−5,0%", fracao: -0.05, sentido: -1 });
  });

  it("todo zero não é 0%: é ausência de base", () => {
    expect(percentual(100n, 0n)).toBeNull();
  });

  it("arredonda a última casa meio para cima", () => {
    expect(percentual(1n, 3n)?.texto).toBe("33,3%");
    expect(percentual(2n, 3n)?.texto).toBe("66,7%");
  });
});

describe("prazoMedio", () => {
  it("pondera pelos valores: o título grande pesa mais", () => {
    expect(
      prazoMedio([
        { dias: 10, valor: 90000n },
        { dias: 40, valor: 10000n },
      ]),
    ).toBe(13);
  });

  it("sem peso, não há média", () => {
    expect(prazoMedio([])).toBeNull();
    expect(prazoMedio([{ dias: 5, valor: 0n }])).toBeNull();
  });
});

describe("montarIndicadores", () => {
  it("faturamento, glosa e ticket médio saem do líquido e dos procedimentos", () => {
    const i = montarIndicadores(base());
    expect(i.bruto).toBe(60_000_000n);
    expect(i.liquido).toBe(54_000_000n);
    expect(i.taxaDeGlosa?.texto).toBe("10,0%");
    expect(i.ticketMedio).toBe(20_000n); // R$ 200,00
  });

  it("margem bruta é o líquido menos o repasse; EBITDA desconta os custos pagos", () => {
    const i = montarIndicadores(base());
    expect(i.margemBruta?.texto).toBe("50,0%");
    expect(i.ebitda).toBe(9_000_000n);
    expect(i.margemLiquida?.texto).toBe("16,7%");
  });

  it("ponto de equilíbrio cobre o custo fixo com a margem de contribuição", () => {
    // (450.000 pagos − 270.000 de repasse) ÷ margem de contribuição 0,5 = 360.000
    const i = montarIndicadores(base());
    expect(i.pontoDeEquilibrio).toBe(36_000_000n);
    expect(coberturaDoEquilibrio(i)).toBeCloseTo(0.667, 3);
  });

  it("margem de contribuição negativa não gera ponto de equilíbrio", () => {
    const i = montarIndicadores(base({ repasse: "600000.00" }));
    expect(i.margemBruta?.texto).toBe("−11,1%");
    expect(i.pontoDeEquilibrio).toBeNull();
  });

  it("sem repasse não há margem bruta nem ponto de equilíbrio, mas o EBITDA segue a conta paga", () => {
    const i = montarIndicadores(base({ repasse: null }));
    expect(i.margemBruta).toBeNull();
    expect(i.pontoDeEquilibrio).toBeNull();
    expect(i.ebitda).toBe(9_000_000n);
    expect(i.margemLiquida?.texto).toBe("16,7%");
  });

  it("mês sem procedimento não tem ticket médio", () => {
    const i = montarIndicadores(base({ procedimentos: 0 }));
    expect(i.ticketMedio).toBeNull();
  });

  it("sem contas pagas não há resultado: ausente não é zero", () => {
    const i = montarIndicadores(base({ custos: null }));
    expect(i.ebitda).toBeNull();
    expect(i.margemLiquida).toBeNull();
    expect(i.pontoDeEquilibrio).toBeNull();
  });

  it("produtividade é procedimento por profissional, e fica nula sem profissionais", () => {
    expect(montarIndicadores(base()).produtividade).toEqual({
      procedimentosPorProfissional: 100,
      profissionais: 27,
    });
    expect(montarIndicadores(base({ profissionaisAtivos: null })).produtividade).toEqual({
      procedimentosPorProfissional: null,
      profissionais: null,
    });
  });

  it("ocupação nunca é estimada: o Hub não tem agenda", () => {
    expect(montarIndicadores(base()).ocupacao).toBeNull();
  });

  it("traz as premissas junto do número, para a tela poder explicar a conta", () => {
    const i = montarIndicadores(base());
    expect(i.premissas.length).toBeGreaterThan(3);
    expect(i.premissas.map((p) => p.rotulo)).toContain("Ponto de equilíbrio");
  });
});
