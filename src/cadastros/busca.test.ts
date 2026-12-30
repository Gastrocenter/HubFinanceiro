import { describe, expect, it } from "vitest";
import { contemBusca } from "./busca";

describe("busca de cadastros", () => {
  it("compara sem acento e sem maiúsculas; vazia acha tudo", () => {
    expect(contemBusca("Hospital São José", "sao jose")).toBe(true);
    expect(contemBusca("UNIMED JF", "unimed")).toBe(true);
    expect(contemBusca("Cemig", "light")).toBe(false);
    expect(contemBusca("Cemig", "")).toBe(true);
  });
});
