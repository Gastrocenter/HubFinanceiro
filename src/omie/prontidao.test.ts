import { describe, expect, it } from "vitest";
import { lerProntidao, textoDaProntidao } from "./prontidao";

describe("prontidão para o Omie (issue 25)", () => {
  it("conta sem falta e com app está pronta", () => {
    const p = lerProntidao({ id: 1, app: "stella", fora: false, faltas: [] });
    expect(p).toEqual({ estado: "pronta", app: "stella" });
    expect(textoDaProntidao(p)).toBe("Pronta");
  });

  it("raiz 0, transferência e transição não vão", () => {
    expect(textoDaProntidao(lerProntidao({ id: 1, app: null, fora: true, faltas: [] }))).toBe("Não vai ao Omie");
  });

  it("lista as faltas na ordem do envio", () => {
    const p = lerProntidao({ id: 1, app: "sabin", fora: false, faltas: ["departamento", "categoria"] });
    expect(p).toEqual({ estado: "falta", faltas: ["categoria", "departamento"] });
    expect(textoDaProntidao(p)).toBe("Falta categoria do Omie e departamento");
    expect(textoDaProntidao(lerProntidao({ id: 1, app: "sabin", fora: false, faltas: ["cliente", "categoria", "departamento"] }))).toBe(
      "Falta categoria do Omie, departamento e fornecedor ou cliente",
    );
  });

  it("conta a receber num item de despesa não está pronta (issue 57)", () => {
    const p = lerProntidao({ id: 1, app: "sabin", fora: false, faltas: ["categoria_de_despesa"] });
    expect(p).toEqual({ estado: "falta", faltas: ["categoria_de_despesa"] });
    expect(textoDaProntidao(p)).toBe("Falta item de receita (o item é de despesa)");
  });

  it("falta que a tela não conhece nunca vira 'pronta'", () => {
    expect(lerProntidao({ id: 1, app: "stella", fora: false, faltas: ["nova"] }).estado).toBe("falta");
    expect(lerProntidao({ id: 1, app: null, fora: false, faltas: [] }).estado).toBe("falta");
  });

  it("falta de conta corrente da unidade entra antes do cliente (issue 26)", () => {
    expect(textoDaProntidao(lerProntidao({ id: 1, app: "stella", fora: false, faltas: ["cliente", "conta_corrente"] }))).toBe(
      "Falta conta corrente e fornecedor ou cliente",
    );
  });

  it("conta já num título enviado aparece como enviada; erro no envio não", () => {
    expect(lerProntidao({ id: 1, app: "stella", fora: false, faltas: [], envio: "enviado" })).toEqual({ estado: "enviada", app: "stella" });
    expect(lerProntidao({ id: 1, app: "stella", fora: false, faltas: [], envio: "pendente" }).estado).toBe("pronta");
    expect(textoDaProntidao({ estado: "enviada", app: "stella" })).toBe("Enviada");
  });

  it("conta fora da leitura não tem prontidão", () => {
    expect(textoDaProntidao(lerProntidao(undefined))).toBe("—");
  });
});
