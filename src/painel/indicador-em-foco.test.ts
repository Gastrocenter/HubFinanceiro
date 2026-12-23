import { describe, expect, it } from "vitest";
import { montarIndicadores, type BaseDoMes } from "@/dominio/indicadores-financeiros";
import {
  CHAVES_DA_LISTA,
  CHAVES_DOS_INDICADORES,
  FONTES_DO_INDICADOR,
  INDICADOR_PADRAO,
  INDICADORES_DO_TOPO,
  INDICADORES,
  compararDias,
  compararNumero,
  compararPontos,
  compararReais,
  lerIndicadorEscolhido,
  tomDaComparacao,
} from "./indicador-em-foco";

const base = (over: Partial<BaseDoMes> = {}): BaseDoMes => ({
  mes: "2026-11",
  bruto: "600000.00",
  glosa: "60000.00",
  liquido: "540000.00",
  procedimentos: 2700,
  dre: { receitaOperacional: "500000.00", custosVariaveis: "200000.00", despesasVariaveis: "50000.00", despesasFixas: "180000.00" },
  custos: "450000.00",
  prazos: null,
  profissionaisAtivos: 27,
  ...over,
});

describe("lerIndicadorEscolhido", () => {
  it("aceita só as oito chaves; o resto volta ao faturamento", () => {
    expect(lerIndicadorEscolhido("glosa")).toBe("glosa");
    expect(lerIndicadorEscolhido(undefined)).toBe("equilibrio");
    expect(lerIndicadorEscolhido("ocupacao")).toBe("equilibrio");
    // Os do topo continuam abrindo pelo endereço: o cartão do Dashboard leva para eles.
    expect(lerIndicadorEscolhido("faturamento")).toBe("faturamento");
  });

  it("a taxa de ocupação saiu: o Hub não tem a agenda", () => {
    expect(CHAVES_DOS_INDICADORES).toHaveLength(8);
    expect(CHAVES_DOS_INDICADORES).not.toContain("ocupacao");
  });

  it("a lista e o topo dividem os oito, sem repetir", () => {
    expect([...INDICADORES_DO_TOPO, ...CHAVES_DA_LISTA].sort()).toEqual([...CHAVES_DOS_INDICADORES].sort());
    expect(CHAVES_DA_LISTA).toContain(INDICADOR_PADRAO);
  });
});

describe("comparações", () => {
  it("reais: percentual e diferença, com o sinal tipográfico", () => {
    expect(compararReais(110000n, 100000n)).toEqual({ sentido: "alta", texto: "+10% (+R$ 100,00)" });
    expect(compararReais(90000n, 100000n)?.texto).toBe("−10% (−R$ 100,00)");
    expect(compararReais(null, 100000n)).toBeNull();
  });

  it("porcentagem compara em pontos percentuais, não em %", () => {
    const p = (fracao: number) => ({ fracao, texto: "", sentido: 0 as const });
    expect(compararPontos(p(0.43), p(0.41))).toEqual({ sentido: "alta", texto: "+2,0 p.p." });
    expect(compararPontos(p(0.031), p(0.036))).toEqual({ sentido: "queda", texto: "−0,5 p.p." });
    expect(compararPontos(p(0.2), p(0.2))).toEqual({ sentido: "igual", texto: "0,0 p.p." });
  });

  it("dias e número", () => {
    expect(compararDias(38, 41)).toEqual({ sentido: "queda", texto: "−3 dias" });
    expect(compararDias(5, 4)?.texto).toBe("+1 dia");
    expect(compararNumero(92, 88)).toEqual({ sentido: "alta", texto: "+5%" });
    expect(compararNumero(10, 0)).toBeNull();
  });

  it("subir é bom no faturamento e ruim na glosa e no prazo", () => {
    const alta = { sentido: "alta" as const, texto: "" };
    expect(tomDaComparacao(alta, INDICADORES.faturamento.polaridade)).toBe("bom");
    expect(tomDaComparacao(alta, INDICADORES.glosa.polaridade)).toBe("ruim");
    expect(tomDaComparacao(alta, INDICADORES.prazo.polaridade)).toBe("ruim");
    expect(tomDaComparacao({ sentido: "igual", texto: "" }, "positiva")).toBe("neutro");
  });
});

describe("INDICADORES", () => {
  const i = montarIndicadores(base());

  it("faturamento mostra o líquido e explica bruto, glosa e procedimentos", () => {
    const l = INDICADORES.faturamento.ler(i);
    expect(l.valor).toBe("R$ 540.000,00");
    expect(l.numero).toBe(540000);
    expect(l.detalhe).toContain("R$ 600.000,00");
    expect(l.detalhe).toContain("2.700 procedimentos");
  });

  it("margem vira número em pontos para o gráfico", () => {
    const l = INDICADORES.margem.ler(i);
    expect(l.valor).toBe("50,0%");
    expect(l.numero).toBe(50);
  });

  it("sem fonte, o valor é — e o detalhe diz o porquê, nunca zero", () => {
    const vazio = montarIndicadores(base({ dre: null, custos: null }));
    expect(INDICADORES.margem.ler(vazio)).toMatchObject({ valor: "—", numero: null });
    expect(INDICADORES.ebitda.ler(vazio).detalhe).toMatch(/sem cálculo/);
  });

  it("sem produção no mês comparado, não compara", () => {
    const anterior = montarIndicadores(base({ procedimentos: 0, bruto: "0", glosa: "0", liquido: "0" }));
    expect(INDICADORES.faturamento.comparar(i, anterior)).toBeNull();
  });

  it("todo indicador tem premissa e tela dona", () => {
    for (const chave of CHAVES_DOS_INDICADORES) {
      expect(INDICADORES[chave].premissa.length).toBeGreaterThan(20);
      expect(INDICADORES[chave].dona.caminho).toMatch(/^\//);
    }
  });
});

describe("FONTES_DO_INDICADOR", () => {
  it("cada indicador dá o mesmo valor lendo só as fontes dele", () => {
    const completa = base({ prazos: [{ dias: 12, valor: 100000n }, { dias: 30, valor: 50000n }] });
    const cheio = montarIndicadores(completa);
    for (const chave of CHAVES_DOS_INDICADORES) {
      const fontes = FONTES_DO_INDICADOR[chave];
      const so = montarIndicadores({
        ...completa,
        dre: fontes.includes("dre") ? completa.dre : null,
        custos: fontes.includes("categorias") ? completa.custos : null,
        prazos: fontes.includes("prazos") ? completa.prazos : null,
      });
      expect(INDICADORES[chave].ler(so), chave).toEqual(INDICADORES[chave].ler(cheio));
    }
  });
});
