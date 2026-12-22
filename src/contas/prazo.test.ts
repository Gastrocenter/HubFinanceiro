import { describe, expect, it } from "vitest";
import { prazoDoVencimento } from "./prazo";

describe("prazoDoVencimento", () => {
  const hoje = "2026-12-22";

  it("vencida: quantos dias de atraso, em tom de erro", () => {
    expect(prazoDoVencimento("2026-12-17", hoje, false)).toEqual({ texto: "venceu há 5 dias", tom: "erro" });
    expect(prazoDoVencimento("2026-12-21", hoje, false)).toEqual({ texto: "venceu ontem", tom: "erro" });
    expect(prazoDoVencimento("2026-11-22", hoje, false)?.texto).toBe("venceu há 30 dias");
  });

  it("perto de vencer: hoje, amanhã e até 7 dias, em tom de atenção", () => {
    expect(prazoDoVencimento("2026-12-22", hoje, false)).toEqual({ texto: "vence hoje", tom: "atencao" });
    expect(prazoDoVencimento("2026-12-23", hoje, false)?.texto).toBe("vence amanhã");
    expect(prazoDoVencimento("2026-12-29", hoje, false)?.texto).toBe("vence em 7 dias");
    expect(prazoDoVencimento("2027-01-02", "2026-12-28", false)?.texto).toBe("vence em 5 dias");
  });

  it("longe, paga ou sem vencimento: sem prazo", () => {
    expect(prazoDoVencimento("2026-12-30", hoje, false)).toBeNull();
    expect(prazoDoVencimento("2026-12-01", hoje, true)).toBeNull();
    expect(prazoDoVencimento("", hoje, false)).toBeNull();
  });
});
