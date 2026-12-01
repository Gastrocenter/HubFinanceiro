import { describe, expect, it } from "vitest";
import { montarResultado, type TotalDoResultado } from "./resultado";

const linha = (l: Partial<TotalDoResultado> & Pick<TotalDoResultado, "natureza" | "classe" | "total">): TotalDoResultado => ({
  motivo: null,
  abaixoDaLinha: false,
  contas: 1,
  ...l,
});

describe("montarResultado (issue 16)", () => {
  it("realizado = recebido − pago, exato", () => {
    const r = montarResultado([
      linha({ natureza: "receber", classe: "realizado", total: "1000.10" }),
      linha({ natureza: "pagar", classe: "realizado", total: "400.05" }),
    ]);
    expect(r).toMatchObject({ recebido: "1000.1", pago: "400.05", realizado: "600.05" });
  });

  it("previsto = realizado + a receber − a pagar até o fim do mês; o vencido fica à parte e não entra", () => {
    const r = montarResultado([
      linha({ natureza: "receber", classe: "realizado", total: "1000" }),
      linha({ natureza: "pagar", classe: "realizado", total: "400" }),
      linha({ natureza: "receber", classe: "a_vencer", total: "300" }),
      linha({ natureza: "pagar", classe: "a_vencer", total: "500" }),
      linha({ natureza: "receber", classe: "vencido", total: "70" }),
      linha({ natureza: "pagar", classe: "vencido", total: "90" }),
    ]);
    expect(r).toMatchObject({
      realizado: "600",
      aReceber: "300",
      aPagar: "500",
      previsto: "400",
      vencidoAReceber: "70",
      vencidoAPagar: "90",
    });
  });

  it("o que tem motivo de fora não entra em nenhum número do destaque, e aparece somado por motivo", () => {
    const r = montarResultado([
      linha({ natureza: "receber", classe: "realizado", total: "1000" }),
      linha({ natureza: "receber", classe: "realizado", motivo: "Transição de sistema", total: "101190.50" }),
      linha({ natureza: "pagar", classe: "realizado", motivo: "Transferência", total: "220300" }),
      linha({ natureza: "receber", classe: "realizado", motivo: "Transferência", total: "220300" }),
      linha({ natureza: "pagar", classe: "a_vencer", motivo: "Investimento", abaixoDaLinha: true, total: "50" }),
      linha({ natureza: "pagar", classe: "vencido", motivo: "Retirada", abaixoDaLinha: true, total: "10" }),
    ]);
    expect(r).toMatchObject({ realizado: "1000", previsto: "1000", vencidoAPagar: "0", aPagar: "0" });
    expect(r.fora).toEqual([
      { motivo: "Investimento", abaixoDaLinha: true, contas: 1, pago: "0", recebido: "0", emAberto: "50" },
      { motivo: "Retirada", abaixoDaLinha: true, contas: 1, pago: "0", recebido: "0", emAberto: "10" },
      { motivo: "Transferência", abaixoDaLinha: false, contas: 2, pago: "220300", recebido: "220300", emAberto: "0" },
      { motivo: "Transição de sistema", abaixoDaLinha: false, contas: 1, pago: "0", recebido: "101190.5", emAberto: "0" },
    ]);
  });

  it("mês sem contas: tudo zero e nenhuma conta", () => {
    expect(montarResultado([])).toMatchObject({ realizado: "0", previsto: "0", vencidoAReceber: "0", vencidoAPagar: "0", contas: 0 });
  });

  it("resultado negativo sai com sinal", () => {
    const r = montarResultado([
      linha({ natureza: "receber", classe: "realizado", total: "100" }),
      linha({ natureza: "pagar", classe: "realizado", total: "250.5" }),
    ]);
    expect(r.realizado).toBe("-150.5");
  });

  it("conta as contas que entram no destaque", () => {
    const r = montarResultado([
      linha({ natureza: "receber", classe: "realizado", total: "1", contas: 3 }),
      linha({ natureza: "pagar", classe: "vencido", total: "1", contas: 2 }),
      linha({ natureza: "pagar", classe: "realizado", motivo: "Transferência", total: "1", contas: 9 }),
    ]);
    expect(r.contas).toBe(5);
  });
});
