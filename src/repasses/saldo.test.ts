import { describe, expect, it } from "vitest";
import { saldosDoMes, totalAPagar, type TituloDoHistorico } from "./saldo";

const t = (mes: string, centavos: string, nome = "Dr. A", id: number | null = 1, unidade: string | null = "stella"): TituloDoHistorico => ({
  mes, profissional_id: id, nome, unidade, total_centavos: centavos,
});
const A = "id:1";

describe("saldosDoMes", () => {
  it("desconto menor que o repasse do mês sai do próprio mês", () => {
    expect(saldosDoMes([t("2026-10", "10000"), t("2026-10", "-3000")], "2026-10").get(A)).toEqual({
      nome: "Dr. A", anterior: 0n, doMes: 7000n, aPagar: 7000n, paraOProximo: 0n, origem: [],
      porUnidade: [{ unidade: "stella", anterior: 0n, doMes: 7000n, aPagar: 7000n, paraOProximo: 0n, origem: [] }],
    });
  });

  it("desconto maior que o repasse vira débito e nada é pago", () => {
    expect(saldosDoMes([t("2026-10", "-3000")], "2026-10").get(A)).toMatchObject({ aPagar: 0n, paraOProximo: -3000n });
  });

  it("o débito atravessa os meses até o médico ter o que receber", () => {
    const titulos = [t("2026-08", "-3000"), t("2026-09", "-500"), t("2026-11", "1000"), t("2026-12", "9000")];
    expect(saldosDoMes(titulos, "2026-09").get(A)).toMatchObject({ anterior: -3000n, aPagar: 0n, paraOProximo: -3500n });
    // Outubro sem título: o médico continua na lista, com o débito parado.
    expect(saldosDoMes(titulos, "2026-10").get(A)).toMatchObject({ anterior: -3500n, doMes: 0n, aPagar: 0n, paraOProximo: -3500n });
    expect(saldosDoMes(titulos, "2026-11").get(A)).toMatchObject({ anterior: -3500n, aPagar: 0n, paraOProximo: -2500n });
    expect(saldosDoMes(titulos, "2026-12").get(A)).toMatchObject({ anterior: -2500n, aPagar: 6500n, paraOProximo: 0n });
  });

  it("repasse positivo é pago no mês e não vira crédito para abater débito futuro", () => {
    const titulos = [t("2026-09", "9000"), t("2026-10", "-3000")];
    expect(saldosDoMes(titulos, "2026-10").get(A)).toMatchObject({ anterior: 0n, aPagar: 0n, paraOProximo: -3000n });
  });

  it("ignora meses futuros, não depende da ordem e separa os profissionais", () => {
    const titulos = [t("2026-11", "99999"), t("2026-10", "500"), t("2026-09", "-200"), t("2026-10", "700", "Dra. B", null)];
    const s = saldosDoMes(titulos, "2026-10");
    expect(s.get(A)).toMatchObject({ anterior: -200n, aPagar: 300n });
    expect(s.get("nome:Dra. B")).toMatchObject({ aPagar: 700n });
    expect(totalAPagar(s)).toBe(1000n);
  });

  it("explica de que meses veio o débito anterior, desde a última vez que ele zerou", () => {
    const titulos = [t("2026-06", "-900"), t("2026-07", "5000"), t("2026-08", "-3000"), t("2026-09", "-500"), t("2026-10", "1000")];
    expect(saldosDoMes(titulos, "2026-10").get(A)?.origem).toEqual([
      { mes: "2026-08", unidade: "stella", doMes: -3000n, debitoDepois: -3000n },
      { mes: "2026-09", unidade: "stella", doMes: -500n, debitoDepois: -3500n },
    ]);
    expect(saldosDoMes(titulos, "2026-08").get(A)?.origem).toEqual([]);
  });

  it("quem já quitou e não tem título no mês não aparece", () => {
    expect(saldosDoMes([t("2026-09", "100")], "2026-10").size).toBe(0);
  });

  describe("cada unidade tem o seu débito (17/12/2026)", () => {
    const sabin = (mes: string, centavos: string) => t(mes, centavos, "Dr. A", 1, "sabin");

    it("o desconto da Sabin não abate o repasse da Stella no mesmo mês", () => {
      const s = saldosDoMes([t("2026-10", "10000"), sabin("2026-10", "-3000")], "2026-10").get(A)!;
      expect(s).toMatchObject({ anterior: 0n, doMes: 7000n, aPagar: 10000n, paraOProximo: -3000n });
      expect(s.porUnidade).toEqual([
        { unidade: "sabin", anterior: 0n, doMes: -3000n, aPagar: 0n, paraOProximo: -3000n, origem: [] },
        { unidade: "stella", anterior: 0n, doMes: 10000n, aPagar: 10000n, paraOProximo: 0n, origem: [] },
      ]);
    });

    it("o débito da Sabin passa de mês só na Sabin e a origem diz a unidade", () => {
      const titulos = [sabin("2026-09", "-3000"), t("2026-10", "5000"), sabin("2026-10", "1000")];
      const s = saldosDoMes(titulos, "2026-10").get(A)!;
      expect(s).toMatchObject({ anterior: -3000n, doMes: 6000n, aPagar: 5000n, paraOProximo: -2000n });
      expect(s.origem).toEqual([{ mes: "2026-09", unidade: "sabin", doMes: -3000n, debitoDepois: -3000n }]);
    });

    it("convênio sem unidade tem saldo próprio e o valor a pagar soma as unidades", () => {
      const s = saldosDoMes([t("2026-10", "100"), sabin("2026-10", "200"), t("2026-10", "-50", "Dr. A", 1, null)], "2026-10");
      expect(s.get(A)?.porUnidade.map((u) => u.unidade)).toEqual(["sabin", "stella", null]);
      expect(totalAPagar(s)).toBe(300n);
    });
  });
});
