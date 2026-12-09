import { describe, expect, it } from "vitest";
import { lerBaixasDosMovimentos } from "./baixas";

const movimento = (detalhes: Record<string, unknown>, resumo: Record<string, unknown> = {}) => ({
  detalhes: { cNatureza: "P", nCodTitulo: 900001, cCodIntTitulo: "PD-STELLA-1-52001", cStatus: "EMABERTO", ...detalhes },
  resumo: { cLiquidado: "N", nValPago: 0, nValAberto: 100, ...resumo },
});

describe("lerBaixasDosMovimentos", () => {
  it("lê a baixa do título: valor pago e data em ISO", () => {
    const [b] = lerBaixasDosMovimentos([
      movimento({ cStatus: "PAGO", dDtPagamento: "15/01/2027" }, { cLiquidado: "S", nValPago: 100.1, nValAberto: 0 }),
    ]);
    expect(b).toEqual({
      natureza: "pagar",
      codigoTitulo: "900001",
      codigoIntegracao: "PD-STELLA-1-52001",
      status: "PAGO",
      liquidado: true,
      valorPago: "100.1",
      valorAberto: "0",
      dataBaixa: "2027-01-15",
    });
  });

  it("título em aberto: sem data e valor pago zero", () => {
    const [b] = lerBaixasDosMovimentos([movimento({ cNatureza: "R", dDtPagamento: "" })]);
    expect(b).toMatchObject({ natureza: "receber", liquidado: false, valorPago: "0", dataBaixa: null });
  });

  it("um item por baixa: junta no título, com a data da última baixa", () => {
    const baixas = lerBaixasDosMovimentos([
      movimento({ dDtPagamento: "10/01/2027", nCodBaixa: 1 }, { cLiquidado: "S", nValPago: 100, nValAberto: 0 }),
      movimento({ dDtPagamento: "20/01/2027", nCodBaixa: 2 }, { cLiquidado: "S", nValPago: 100, nValAberto: 0 }),
      movimento({ nCodTitulo: 900002, dDtPagamento: "05/01/2027" }, { cLiquidado: "S", nValPago: 50 }),
    ]);
    expect(baixas.map((b) => [b.codigoTitulo, b.dataBaixa])).toEqual([
      ["900001", "2027-01-20"],
      ["900002", "2027-01-05"],
    ]);
  });

  it("sem data de pagamento, usa a data de crédito", () => {
    const [b] = lerBaixasDosMovimentos([movimento({ dDtCredito: "03/02/2027" }, { nValPago: 30 })]);
    expect(b.dataBaixa).toBe("2027-02-03");
  });

  it("ignora o que não é título: lançamento de conta corrente e item sem código ou natureza", () => {
    expect(
      lerBaixasDosMovimentos([
        movimento({ cGrupo: "CONTA_CORRENTE_PAG" }),
        movimento({ nCodTitulo: 0 }),
        movimento({ cNatureza: "X" }),
        { resumo: {} },
      ]),
    ).toEqual([]);
  });

  it("título de conta a pagar ou a receber pelo grupo entra", () => {
    expect(lerBaixasDosMovimentos([movimento({ cGrupo: "CONTA_A_PAGAR" })])).toHaveLength(1);
  });
});
