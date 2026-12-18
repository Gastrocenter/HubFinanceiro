import { describe, expect, it } from "vitest";
import type { Resultado } from "@/contas/resultado";
import { saudacao, totaisDoMes } from "./dashboard";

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

describe("totaisDoMes", () => {
  it("receitas = recebido + a receber no mês; despesas = pago + a pagar; o vencido fica de fora", () => {
    const r = { recebido: "100.10", aReceber: "50.005", pago: "30", aPagar: "0.5", vencidoAReceber: "999", vencidoAPagar: "999" } as Resultado;
    expect(totaisDoMes(r)).toEqual({ receitas: "150.105", despesas: "30.5" });
  });
});
