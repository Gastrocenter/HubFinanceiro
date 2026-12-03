import { describe, expect, it } from "vitest";
import { comQuery, trocarParametros } from "./endereco";

describe("trocarParametros", () => {
  it("troca, acrescenta e tira, mantendo o resto", () => {
    expect(trocarParametros("mes=2026-11&ordem=nome", { ordem: "bruto", dir: "asc" })).toBe("mes=2026-11&ordem=bruto&dir=asc");
    expect(trocarParametros("mes=2026-11&periodo=3m", { periodo: null })).toBe("mes=2026-11");
  });
  it("comQuery não deixa ? sozinho", () => {
    expect(comQuery("/medicos", "")).toBe("/medicos");
    expect(comQuery("/medicos", "a=1")).toBe("/medicos?a=1");
  });
});
