import { describe, expect, it } from "vitest";
import { lerPaginaDaResposta, normalizarRegistro } from "./normalizar";
import { dataDoOmie, pedidoDaPagina } from "./servicos";

describe("lerPaginaDaResposta", () => {
  it("lê a lista e o total de páginas de cada estilo de paginação", () => {
    expect(lerPaginaDaResposta("categoria", { pagina: 1, total_de_paginas: 3, categoria_cadastro: [{ codigo: "1.01" }] })).toEqual({
      registros: [{ codigo: "1.01" }],
      totalDePaginas: 3,
    });
    expect(lerPaginaDaResposta("movimento", { nPagina: 1, nTotPaginas: 2, movimentos: [] })).toEqual({ registros: [], totalDePaginas: 2 });
  });

  it("resposta sem a lista é erro, nunca zero registros", () => {
    expect(() => lerPaginaDaResposta("conta_pagar", { pagina: 1 })).toThrow('"conta_pagar_cadastro"');
  });
});

describe("pedidoDaPagina", () => {
  it("põe a página e 50 por página com os nomes de cada serviço", () => {
    expect(pedidoDaPagina("conta_pagar", { filtrar_apenas_alteracao: "S" }, 2)).toEqual({
      filtrar_apenas_alteracao: "S",
      pagina: 2,
      registros_por_pagina: 50,
    });
    expect(pedidoDaPagina("movimento", {}, 1)).toEqual({ nPagina: 1, nRegPorPagina: 50 });
  });

  it("data no formato do Omie", () => {
    expect(dataDoOmie("2026-12-04")).toBe("04/12/2026");
  });
});

describe("normalizarRegistro", () => {
  it("conta a pagar: código, código de integração, documento e a alteração no fuso de São Paulo", () => {
    expect(
      normalizarRegistro("conta_pagar", {
        codigo_lancamento_omie: 2483621234,
        codigo_lancamento_integracao: "HUB-77",
        numero_documento: "NF 10",
        info: { dAlt: "03/12/2026", hAlt: "14:05:09" },
      }),
    ).toEqual({ codigoOmie: "2483621234", codigoIntegracao: "HUB-77", descricao: "NF 10", alteradoNoOmie: "2026-12-03T14:05:09-03:00" });
  });

  it("cliente usa a razão social e cai no nome fantasia", () => {
    expect(normalizarRegistro("cliente", { codigo_cliente_omie: 9, razao_social: " ", nome_fantasia: "Cemig" }).descricao).toBe("Cemig");
  });

  it("categoria e conta corrente", () => {
    expect(normalizarRegistro("categoria", { codigo: "2.01.03", descricao: "Energia" })).toMatchObject({ codigoOmie: "2.01.03", codigoIntegracao: null });
    expect(normalizarRegistro("conta_corrente", { nCodCC: 55, cCodCCInt: "BB", descricao: "Banco do Brasil" })).toMatchObject({
      codigoOmie: "55",
      codigoIntegracao: "BB",
    });
  });

  it("sem o código do Omie é erro", () => {
    expect(() => normalizarRegistro("conta_receber", { numero_documento: "1" })).toThrow("codigo_lancamento_omie");
  });
});
