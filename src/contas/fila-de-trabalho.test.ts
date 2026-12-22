import { describe, expect, it } from "vitest";
import { comFiltros, lerFiltros } from "./filtros";
import { etapasDaFila, filtrosDoPrazo, mudancaDoPrazo, prazoAtivo, somarPorEtapa } from "./fila-de-trabalho";

const hoje = "2026-12-22";

describe("prazos da fila", () => {
  it("cada prazo vira um link que mantém o Omie, a categoria e o fornecedor", () => {
    const f = lerFiltros({ aprovacao: "esperando", fornecedor: "Unimed" }, hoje);
    expect(comFiltros("/contas/pagar", f, mudancaDoPrazo("vencidas", f), hoje)).toBe("/contas/pagar?fila=vencidas&fornecedor=Unimed&aprovacao=esperando");
    expect(comFiltros("/contas/pagar", f, mudancaDoPrazo("pagas", f), hoje)).toBe(
      "/contas/pagar?data=efetivacao&situacao=efetivada&fornecedor=Unimed&aprovacao=esperando",
    );
    const g = lerFiltros({ fila: "vencem" }, hoje);
    expect(comFiltros("/contas/pagar", g, mudancaDoPrazo("mes", g), hoje)).toBe("/contas/pagar");
  });

  it("o prazo ativo sai dos filtros; um período do painel não é nenhum prazo", () => {
    expect(prazoAtivo(lerFiltros({}, hoje))).toBe("mes");
    expect(prazoAtivo(lerFiltros({ fila: "vencidas" }, hoje))).toBe("vencidas");
    expect(prazoAtivo(lerFiltros({ data: "efetivacao", situacao: "efetivada" }, hoje))).toBe("pagas");
    expect(prazoAtivo(lerFiltros({ situacao: "aberta" }, hoje))).toBeNull();
    expect(prazoAtivo(lerFiltros({ de: "2026-12-01", ate: "2026-12-10" }, hoje))).toBeNull();
  });

  it("os filtros do número de um prazo são os da consulta do banco", () => {
    const f = lerFiltros({ categoria: "imposto" }, hoje);
    expect(filtrosDoPrazo("vencidas", f, hoje)).toMatchObject({ de: "2000-01-01", ate: "2026-12-21", situacoes: ["vencida"], categorias: ["imposto"] });
    expect(filtrosDoPrazo("pagas", f, hoje)).toMatchObject({ de: "2026-12-01", ate: "2026-12-31", tipoDeData: "efetivacao" });
  });
});

describe("etapas da fila", () => {
  const zero = { esperando: 0, devolvida: 0, aprovada: 0, bloqueada: 0, erro: 0, mudou: 0, enviada: 0 };

  it("a receber não passa por aprovação; as raras só aparecem com conta ou escolhidas", () => {
    expect(etapasDaFila("pagar", zero, null)).toEqual(["esperando", "aprovada", "erro", "enviada"]);
    expect(etapasDaFila("receber", { ...zero, mudou: 2 }, null)).toEqual(["aprovada", "erro", "mudou", "enviada"]);
    expect(etapasDaFila("pagar", zero, "bloqueada")).toContain("bloqueada");
  });

  it("soma por etapa, ao centavo", () => {
    const s = somarPorEtapa([
      { omie: { estado: "esperando", chave: "a", valor: "0.10", falta: null }, valor: "0.10" },
      { omie: { estado: "esperando", chave: "b", valor: "0.20", falta: null }, valor: "0.20" },
      { omie: { estado: "fora" }, valor: "99.00" },
    ]);
    expect(s.esperando).toEqual({ contas: 2, total: "0.3" });
    expect(s.aprovada.contas).toBe(0);
  });
});
