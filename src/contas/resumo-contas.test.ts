import { describe, expect, it } from "vitest";
import { resumoDasContas, resumoDoPeriodo } from "./resumo-contas";

describe("resumoDoPeriodo (30/12/2026)", () => {
  it("separa a vencer de vencido sem contar vencido duas vezes e soma o total do período", () => {
    const r = resumoDoPeriodo(
      { contas: 11, em_aberto: "169409.20", vencido: "31527.20", efetivado: "35581.12" },
      [
        { situacao: "RECEBIDA", vencida: false },
        { situacao: "RECEBIDA", vencida: false },
        { situacao: "RECEBIDA", vencida: false },
        { situacao: "RECEBER", vencida: false },
        { situacao: "RECEBER", vencida: false },
        { situacao: "RECEBER", vencida: false },
        { situacao: "RECEBER", vencida: false },
        { situacao: "PAGAR", vencida: false },
        { situacao: "PAGAR", vencida: true },
        { situacao: "PAGAR", vencida: true },
        { situacao: "PAGAR", vencida: true },
      ],
    );
    expect(r).toEqual({
      total: "204990.32",
      efetivado: "35581.12",
      aVencer: "137882",
      vencido: "31527.20",
      contas: 11,
      contasEfetivadas: 3,
      contasAVencer: 5,
      contasVencidas: 3,
    });
  });

  it("zera os grupos sem conta e mantém o total igual a pago mais em aberto", () => {
    const r = resumoDoPeriodo(
      { contas: 0, em_aberto: "0", vencido: "0", efetivado: "0" },
      [],
    );
    expect(r).toEqual({
      total: "0",
      efetivado: "0",
      aVencer: "0",
      vencido: "0",
      contas: 0,
      contasEfetivadas: 0,
      contasAVencer: 0,
      contasVencidas: 0,
    });
  });

  it("quando o filtro é só de vencidas, tudo fica no vencido e nada a vencer", () => {
    const r = resumoDoPeriodo(
      { contas: 2, em_aberto: "300.00", vencido: "300.00", efetivado: "0" },
      [
        { situacao: "PAGAR", vencida: true },
        { situacao: "PAGAR", vencida: true },
      ],
    );
    expect(r.aVencer).toBe("0");
    expect(r.vencido).toBe("300.00");
    expect(r.total).toBe("300");
  });
});

describe("resumoDasContas (status escolhido)", () => {
  it("soma por situação as linhas já filtradas pelo status", () => {
    const r = resumoDasContas([
      { valor: "100.10", situacao: "efetivada" },
      { valor: "200.20", situacao: "aberta" },
      { valor: "50.05", situacao: "vencida" },
      { valor: "10", situacao: "efetivada" },
    ]);
    expect(r).toEqual({
      total: "360.35",
      efetivado: "110.1",
      aVencer: "200.2",
      vencido: "50.05",
      contas: 4,
      contasEfetivadas: 2,
      contasAVencer: 1,
      contasVencidas: 1,
    });
  });

  it("sem linhas, todos os números ficam zerados", () => {
    expect(resumoDasContas([])).toEqual({
      total: "0",
      efetivado: "0",
      aVencer: "0",
      vencido: "0",
      contas: 0,
      contasEfetivadas: 0,
      contasAVencer: 0,
      contasVencidas: 0,
    });
  });
});
