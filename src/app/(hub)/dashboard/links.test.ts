import { describe, expect, it } from "vitest";
import { linkDoDre } from "./links";

describe("linkDoDre", () => {
  it("leva a seleção do Dashboard e fica no caixa por padrão", () => {
    expect(linkDoDre("mes=2026-10&aba=sabin&indicador=margem&regime=competencia", "caixa")).toBe("/dre?mes=2026-10&aba=sabin");
  });

  it("na competência, abre o DRE na competência", () => {
    expect(linkDoDre("mes=2026-10&aba=sabin", "competencia")).toBe("/dre?regime=competencia&mes=2026-10&aba=sabin");
  });
});
