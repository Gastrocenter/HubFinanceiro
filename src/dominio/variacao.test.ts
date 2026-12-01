import { describe, expect, it } from "vitest";
import { variacao } from "./variacao";

describe("variacao (issue 15)", () => {
  it("alta: diferença em reais e percentual arredondado, com sinal", () => {
    expect(variacao(100_000n, 92_593n)).toEqual({ sentido: "alta", diferenca: "+R$ 74,07", percentual: "+8%" });
  });

  it("queda: sinal de menos de verdade (−), não hífen", () => {
    expect(variacao(90_000n, 100_000n)).toEqual({ sentido: "queda", diferenca: "−R$ 100,00", percentual: "−10%" });
  });

  it("igual: sem sinal", () => {
    expect(variacao(50_000n, 50_000n)).toEqual({ sentido: "igual", diferenca: "R$ 0,00", percentual: "0%" });
  });

  it("meio ponto percentual arredonda para longe do zero, nos dois sentidos", () => {
    expect(variacao(100_500n, 100_000n).percentual).toBe("+1%");
    expect(variacao(99_500n, 100_000n).percentual).toBe("−1%");
    expect(variacao(100_499n, 100_000n).percentual).toBe("0%");
  });

  it("variação pequena que arredonda para 0% continua mostrando o sentido no valor", () => {
    expect(variacao(100_001n, 100_000n)).toEqual({ sentido: "alta", diferenca: "+R$ 0,01", percentual: "0%" });
  });

  it("mês comparado sem valor: tudo em '—'", () => {
    expect(variacao(100_000n, null)).toEqual({ sentido: null, diferenca: "—", percentual: "—" });
  });

  it("mês comparado em zero: nunca divide por zero, o percentual fica '—' e a diferença aparece", () => {
    expect(variacao(5_000n, 0n)).toEqual({ sentido: "alta", diferenca: "+R$ 50,00", percentual: "—" });
    expect(variacao(0n, 0n)).toEqual({ sentido: "igual", diferenca: "R$ 0,00", percentual: "—" });
  });

  it("mês comparado negativo: o percentual é sobre o tamanho dele, e o sentido segue a diferença", () => {
    expect(variacao(10_000n, -10_000n)).toEqual({ sentido: "alta", diferenca: "+R$ 200,00", percentual: "+200%" });
  });

  it("aceita centavos em texto, como o banco devolve", () => {
    expect(variacao("33036290", "32414203").percentual).toBe("+2%");
  });
});
