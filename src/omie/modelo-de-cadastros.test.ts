import { describe, expect, it } from "vitest";
import { COLUNAS_DO_MODELO, abasDoModelo, tagsDasUnidades } from "./modelo-de-cadastros";

describe("modelo de cadastros do Omie", () => {
  it("tem as 61 colunas de B a BJ", () => {
    expect(COLUNAS_DO_MODELO).toHaveLength(61); // B (2) a BJ (62)
    expect(COLUNAS_DO_MODELO[0]).toBe("Código de Integração");
    expect(COLUNAS_DO_MODELO.at(-1)).toBe("Chave PIX");
  });

  it("cabeçalho na linha 5, dados da linha 6 em ordem de código, e a aba Config com versão e intervalo", () => {
    const [aba, config] = abasDoModelo([
      { codigo: "F051", nome: " Cemig ", tags: ["Stella", "Sabin"], observacao: "Categoria: Administrativo" },
      { codigo: "F002", nome: "Copasa", tags: [], observacao: "" },
    ]);
    expect(aba.nome).toBe("Omie_Clientes_Fornecedores");
    expect(aba.linhas[0]).toMatchObject({ linha: 5, coluna: "B" });
    expect(aba.linhas.slice(1).map((l) => [l.linha, l.valores[0]])).toEqual([[6, "F002"], [7, "F051"]]);
    const cemig = aba.linhas[2].valores;
    expect(cemig.slice(0, 8)).toEqual(["F051", "Cemig", null, "Cemig", "Não", "Sim", null, "Não"]);
    expect(cemig[COLUNAS_DO_MODELO.indexOf("Tags")]).toBe("Stella,Sabin");
    expect(cemig[COLUNAS_DO_MODELO.indexOf("Observação")]).toBe("Categoria: Administrativo");
    expect(cemig[COLUNAS_DO_MODELO.indexOf("CNPJ/CPF")]).toBeNull();
    expect(config.linhas.map((l) => l.valores)).toContainEqual(["Versão", "1.5.17"]);
    expect(config.linhas.map((l) => l.valores)).toContainEqual(["Range", "B6:BJ10005"]);
  });

  it("as tags de unidade seguem a ordem Stella, Sabin e ignoram o caixa", () => {
    expect(tagsDasUnidades(["sabin", "caixa", "stella"])).toEqual(["Stella", "Sabin"]);
    expect(tagsDasUnidades(["caixa"])).toEqual([]);
  });
});
