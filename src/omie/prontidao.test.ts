import { describe, expect, it } from "vitest";
import { lerProntidao, pagaAntesDoComeco, textoDaProntidao } from "./prontidao";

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

describe("pagaAntesDoComeco: a paga antes do começo no Omie não vai para lá", () => {
  const apps = [
    { codigo: "stella", data_de_corte: "2027-01-01" },
    { codigo: "sabin", data_de_corte: "2027-02-01" },
  ];
  const linha = { id: 1, app: "stella", fora: false, faltas: [], envio: null };
  const paga = (vencimento: string | null) => ({ paga: true, vencimento });

  it("só a paga, com vencimento antes do começo do app", () => {
    expect(pagaAntesDoComeco(linha, paga("2026-12-31"), apps)).toBe(true);
    expect(pagaAntesDoComeco(linha, paga("2027-01-01"), apps)).toBe(false);
    expect(pagaAntesDoComeco({ ...linha, app: "sabin" }, paga("2027-01-01"), apps)).toBe(true);
    expect(pagaAntesDoComeco(linha, { paga: false, vencimento: "2026-10-01" }, apps)).toBe(false);
  });

  it("a que já está no Omie continua; sem app, vale o começo mais antigo; sem começo, nenhuma paga vai", () => {
    expect(pagaAntesDoComeco({ ...linha, envio: "enviado" }, paga("2026-10-01"), apps)).toBe(false);
    expect(pagaAntesDoComeco({ ...linha, app: null }, paga("2027-01-10"), apps)).toBe(false);
    expect(pagaAntesDoComeco(linha, paga("2027-05-01"), [{ codigo: "stella", data_de_corte: null }])).toBe(true);
  });
});
