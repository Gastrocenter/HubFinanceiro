import { describe, expect, it } from "vitest";
import { protegerDocumento, protegerHistorico } from "./proteger-historico";

// Nomes e documentos inventados.
describe("protegerHistorico", () => {
  it.each([
    ["PIX RECEBIDO DE MARIA DA SILVA EXEMPLO", "PIX RECEBIDO (nome omitido)"],
    ["Pix recebido - João Exemplo - ***.456.789-**", "Pix recebido (nome omitido)"],
    ["TED RECEBIDA BANCO BRADESCO JOSE SA", "TED RECEBIDA BANCO BRADESCO (nome omitido)"],
    ["MARIA EXEMPLO", "Entrada (nome omitido)"],
    ["PIX_CRED:FULANO-EXEMPLO", "PIX CRED (nome omitido)"],
  ])("entrada: %s → %s", (de, para) => expect(protegerHistorico(de, true)).toBe(para));

  it.each(["UNIMED SAUDE", "CIELO VENDAS DEBITO 0512", "RENDIMENTO APLIC AUTOMATICA", "EMPRESA EXEMPLO LTDA", "TED 12.345.678/0001-90 HOSPITAL EXEMPLO"])(
    "entrada de empresa ou do banco fica: %s",
    (t) => expect(protegerHistorico(t, true)).toBe(t),
  );

  it("na saída o nome fica, sem CPF, e-mail e telefone", () => {
    expect(protegerHistorico("PIX ENVIADO Fornecedor Exemplo 123.456.789-09", false)).toBe("PIX ENVIADO Fornecedor Exemplo");
    expect(protegerHistorico("PIX ENVIADO a@exemplo.com +5532999990000", false)).toBe("PIX ENVIADO");
  });

  it("devolução ao paciente é saída, mas o nome sai", () => {
    expect(protegerHistorico("DEVOLUCAO PIX MARIA EXEMPLO", false)).toBe("DEVOLUCAO PIX (nome omitido)");
    expect(protegerHistorico("PIX ESTORNADO MARIA EXEMPLO", false)).toBe("PIX ESTORNADO (nome omitido)");
  });
});

it("documento com tamanho de CPF não fica", () => {
  expect(["123456", "12345678909", "123.456.789-09", "MARIA EXEMPLO", "0000", "", null].map(protegerDocumento)).toEqual(["123456", null, null, null, null, null, null]);
});
