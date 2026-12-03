import { describe, expect, it } from "vitest";
import { contemBusca, lerBusca, trechoParaIlike } from "./busca";

describe("busca de cadastros", () => {
  it("compara sem acento e sem maiúsculas; vazia acha tudo", () => {
    expect(contemBusca("Hospital São José", "sao jose")).toBe(true);
    expect(contemBusca("UNIMED JF", "unimed")).toBe(true);
    expect(contemBusca("Cemig", "light")).toBe(false);
    expect(contemBusca("Cemig", "")).toBe(true);
  });
  it("lê do endereço, aparando e limitando o tamanho", () => {
    expect(lerBusca({ q: "  cemig " })).toBe("cemig");
    expect(lerBusca({})).toBe("");
    expect(lerBusca({ q: "x".repeat(200) })).toHaveLength(100);
  });
  it("escapa os curingas do ilike", () => {
    expect(trechoParaIlike("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
});
