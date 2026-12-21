import { describe, expect, it } from "vitest";
import { acaoDoComprovante, escolherAnexo, lerLinkDoAnexo, pedidoDeListarAnexos, pedidoDeObterAnexo } from "./comprovante";

const anexo = (nIdAnexo: number, cNomeArquivo: string, dInc: string, hInc = "10:00:00", extra: Record<string, string> = {}) => ({
  cTabela: "conta-pagar",
  nId: 123,
  nIdAnexo,
  cNomeArquivo,
  info: { dInc, hInc, ...extra },
});

describe("pedidoDeListarAnexos", () => {
  it("lista os anexos do título na tabela da natureza", () => {
    expect(pedidoDeListarAnexos("pagar", "123")).toEqual({
      servico: "geral/anexo",
      call: "ListarAnexo",
      param: { nPagina: 1, nRegPorPagina: 50, cTabela: "conta-pagar", nId: 123 },
    });
    expect(pedidoDeListarAnexos("receber", "9").param.cTabela).toBe("conta-receber");
  });

  it("recusa código que não é número", () => {
    expect(() => pedidoDeListarAnexos("pagar", "12a")).toThrow();
  });
});

describe("escolherAnexo", () => {
  it("pega o mais recente, pela alteração ou pela inclusão", () => {
    const resposta = {
      listaAnexos: [
        anexo(1, "boleto.pdf", "10/01/2027"),
        anexo(2, "comprovante.pdf", "25/01/2027", "14:30:00"),
        anexo(3, "nota.pdf", "05/01/2027", "09:00:00", { dAlt: "20/01/2027", hAlt: "08:00:00" }),
      ],
    };
    expect(escolherAnexo(resposta)?.cNomeArquivo).toBe("comprovante.pdf");
  });

  it("no mesmo instante, vale o anexo de id maior", () => {
    expect(escolherAnexo({ listaAnexos: [anexo(4, "a.pdf", "25/01/2027"), anexo(7, "b.pdf", "25/01/2027")] })?.nIdAnexo).toBe(7);
  });

  it("sem anexo, ou com anexo sem id ou nome, é null", () => {
    expect(escolherAnexo({ listaAnexos: [] })).toBeNull();
    expect(escolherAnexo({})).toBeNull();
    expect(escolherAnexo(undefined)).toBeNull();
    expect(escolherAnexo({ listaAnexos: [{ nIdAnexo: 0, cNomeArquivo: "x.pdf" }, { nIdAnexo: 5, cNomeArquivo: " " }] })).toBeNull();
  });
});

describe("pedidoDeObterAnexo e lerLinkDoAnexo", () => {
  it("pede o link do anexo escolhido", () => {
    const a = { cTabela: "conta-pagar", nId: 123, nIdAnexo: 2, cNomeArquivo: "comprovante.pdf" };
    expect(pedidoDeObterAnexo("pagar", "123", a).param).toEqual({ cTabela: "conta-pagar", nId: 123, nIdAnexo: 2, cNomeArquivo: "comprovante.pdf" });
  });

  it("só aceita link https", () => {
    expect(lerLinkDoAnexo({ cLinkDownload: "https://arquivos.exemplo/x.pdf" })).toBe("https://arquivos.exemplo/x.pdf");
    expect(lerLinkDoAnexo({ cLinkDownload: "http://arquivos.exemplo/x.pdf" })).toBeNull();
    expect(lerLinkDoAnexo({ cLinkDownload: "javascript:alert(1)" })).toBeNull();
    expect(lerLinkDoAnexo({})).toBeNull();
  });
});

describe("acaoDoComprovante", () => {
  it("repasse pede ver_repasse; conta pede ver_contas", () => {
    expect(acaoDoComprovante("HUB-RPM-STELLA-12-202701")).toBe("ver_repasse");
    expect(acaoDoComprovante("PD-123")).toBe("ver_contas");
  });
});
