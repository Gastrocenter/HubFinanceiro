import { describe, expect, it } from "vitest";
import { ArquivoInvalido, contaConfere, dataDoArquivo, decodificar, lerArquivoDoExtrato, separarNovos, valorDoArquivo } from "./ler-arquivo";

const HOJE = "2026-12-31";
// Nomes, números e valores inventados.
const transacao = (data: string, valor: string, memo: string, id = "") =>
  `<STMTTRN><TRNTYPE>OTHER\n<DTPOSTED>${data}120000[-3:BRT]\n<TRNAMT>${valor}\n${id ? `<FITID>${id}\n` : ""}<MEMO>${memo}\n</STMTTRN>`;
const ofx = (...t: string[]) =>
  `OFXHEADER:100\n<OFX><BANKACCTFROM><BANKID>001<ACCTID>12345-6</BANKACCTFROM><BANKTRANLIST>${t.join("\n")}</BANKTRANLIST><LEDGERBAL><BALAMT>1500.75<DTASOF>20261130</LEDGERBAL></OFX>`;

describe("valorDoArquivo", () => {
  it.each([
    ["R$ -1.350,00", "-1350.00"],
    ["1350.5", "1350.50"],
    ["1,350.00", "1350.00"],
    ["-18,50", "-18.50"],
    ["120,00 D", "-120.00"],
    ["120,00C", "120.00"],
    ["120,00-", "-120.00"],
    ["+0010", "10.00"],
    ["-0,00", "0.00"],
  ])("%s → %s", (texto, valor) => expect(valorDoArquivo(texto)).toBe(valor));

  it("não adivinha formato ambíguo ou texto", () => {
    expect([valorDoArquivo("1.234"), valorDoArquivo("abc"), valorDoArquivo(""), valorDoArquivo("1,2,3")]).toEqual([null, null, null, null]);
  });
});

describe("dataDoArquivo", () => {
  it("aceita os formatos dos bancos e recusa dia que não existe", () => {
    expect(["02/12/2026", "02-12-26", "2026-12-02"].map(dataDoArquivo)).toEqual(["2026-12-02", "2026-12-02", "2026-12-02"]);
    expect(["31/02/2026", "00/00/0000", "ontem"].map(dataDoArquivo)).toEqual([null, null, null]);
  });
});

describe("OFX", () => {
  it("lê os movimentos, a conta e o saldo, com etiqueta sem fechar", () => {
    const r = lerArquivoDoExtrato(ofx(transacao("20261105", "-350.25", "PIX ENVIADO Fornecedor Exemplo &amp; Cia", "A1"), transacao("20261106", "120.00", "RENDIMENTO APLIC", "A2")), HOJE);
    expect(r).toMatchObject({ formato: "ofx", contaDoArquivo: "12345-6", saldo: "1500.75", de: "2026-11-05", ate: "2026-11-06", futuros: 0 });
    expect(r.movimentos.map((m) => [m.data, m.valor, m.historico])).toEqual([
      ["2026-11-05", "-350.25", "PIX ENVIADO Fornecedor Exemplo & Cia"],
      ["2026-11-06", "120.00", "RENDIMENTO APLIC"],
    ]);
  });

  it("FITID repetido em lançamentos diferentes não os junta", () => {
    const r = lerArquivoDoExtrato(ofx(transacao("20261105", "-10.00", "TAR", "X"), transacao("20261105", "-20.00", "TAR", "X"), transacao("20261105", "-20.00", "TAR", "X")), HOJE);
    expect(new Set(r.movimentos.map((m) => m.codigo)).size).toBe(3);
  });

  it("deixa de fora saldo, valor zero e data futura", () => {
    const r = lerArquivoDoExtrato(
      ofx(transacao("20261105", "-10.00", "TARIFA"), transacao("20261105", "900.00", "SALDO DO DIA"), transacao("20261105", "0.00", "TARIFA"), transacao("20270105", "-5.00", "TARIFA")),
      HOJE,
    );
    expect(r.movimentos).toHaveLength(1);
    expect(r.futuros).toBe(1);
  });

  it("recusa duas contas no mesmo arquivo e lançamento ilegível", () => {
    expect(() => lerArquivoDoExtrato(`${ofx(transacao("20261105", "1", "PIX"))}<ACCTID>999`, HOJE)).toThrow("mais de uma conta");
    expect(() => lerArquivoDoExtrato(ofx(transacao("20261199", "1", "PIX")), HOJE)).toThrow("1º lançamento");
    expect(() => lerArquivoDoExtrato(ofx(), HOJE)).toThrow(ArquivoInvalido);
  });
});

describe("CSV", () => {
  it("lê data;histórico;valor sem cabeçalho", () => {
    const r = lerArquivoDoExtrato("02/12/2026;TARIFA PACOTE;-18,50\r\n03/12/2026;RENDIMENTO;1.350,00\r\n", HOJE);
    expect(r).toMatchObject({ formato: "csv", contaDoArquivo: null, saldo: null });
    expect(r.movimentos.map((m) => m.valor)).toEqual(["-18.50", "1350.00"]);
  });

  it("acha o cabeçalho depois das linhas do banco e pula saldo e total", () => {
    const texto = ["Banco Exemplo;;;", "Período: 01/12 a 31/12;;;", "Data;Lançamento;Documento;Valor", "01/12/2026;SALDO ANTERIOR;;1.000,00", "02/12/2026;TARIFA;123;-18,50", ";;;", "Total;;;981,50"].join("\n");
    expect(lerArquivoDoExtrato(texto, HOJE).movimentos).toMatchObject([{ data: "2026-12-02", valor: "-18.50", documento: "123" }]);
  });

  it("lê crédito e débito em colunas separadas, e o tipo D/C", () => {
    const colunas = lerArquivoDoExtrato("Data;Histórico;Crédito;Débito\n02/12/2026;TARIFA;;18,50\n03/12/2026;RENDIMENTO;5,00;0,00", HOJE);
    expect(colunas.movimentos.map((m) => m.valor)).toEqual(["-18.50", "5.00"]);
    const tipo = lerArquivoDoExtrato("Data;Descrição;Valor;D/C\n02/12/2026;TARIFA;18,50;D\n03/12/2026;RENDIMENTO;5,00;C", HOJE);
    expect(tipo.movimentos.map((m) => m.valor)).toEqual(["-18.50", "5.00"]);
  });

  it("separado por vírgula, com aspas", () => {
    expect(lerArquivoDoExtrato('Data,Descrição,Valor\n02/12/2026,"TARIFA, PACOTE","-1.018,50"', HOJE).movimentos[0].valor).toBe("-1018.50");
  });

  it("recusa o arquivo inteiro e diz a linha", () => {
    expect(() => lerArquivoDoExtrato("02/12/2026;TARIFA;-18,50\n03/12/2026;TARIFA;dez reais", HOJE)).toThrow("Linha 2 do arquivo: não reconheci o valor");
    expect(() => lerArquivoDoExtrato("02/12/2026;TARIFA;-18,50\n31/02/2026;TARIFA;1,00", HOJE)).toThrow("Linha 2 do arquivo: não reconheci a data");
    expect(() => lerArquivoDoExtrato("", HOJE)).toThrow("Não encontrei lançamentos");
  });
});

it("lê UTF-8 e Windows-1252", () => {
  expect(decodificar(new TextEncoder().encode("Crédito"))).toBe("Crédito");
  expect(decodificar(Uint8Array.from([0x43, 0x72, 0xe9, 0x64]))).toBe("Créd");
});

it("não deixa sair nome nem CPF de quem pagou", () => {
  const r = lerArquivoDoExtrato(`Data;Histórico;Documento;Valor\n02/12/2026;PIX RECEBIDO MARIA EXEMPLO 123.456.789-09;12345678909;350,00`, HOJE);
  expect(JSON.stringify(r)).not.toMatch(/MARIA|EXEMPLO|123\.?456/);
});

describe("separarNovos", () => {
  const ler = (t: string) => lerArquivoDoExtrato(t, HOJE).movimentos;
  const duas = "02/12/2026;TARIFA;-18,50\n02/12/2026;TARIFA;-18,50";

  it("o mesmo arquivo de novo não traz nada", () => {
    expect(separarNovos(ler(duas), ler(duas))).toEqual([]);
  });

  it("duas tarifas iguais no mesmo dia são dois movimentos", () => {
    expect(separarNovos(ler(duas), [])).toHaveLength(2);
    expect(separarNovos(ler(duas), ler("02/12/2026;TARIFA;-18,50"))).toHaveLength(1);
  });

  it("período que se sobrepõe só traz o que falta", () => {
    expect(separarNovos(ler(`${duas}\n05/12/2026;TARIFA;-1,00`), ler(duas)).map((m) => m.data)).toEqual(["2026-12-05"]);
  });

  it("reconhece em OFX o que já entrou por CSV", () => {
    const emOfx = ler(ofx(transacao("20261202", "-18.50", "TAR PACOTE", "9"), transacao("20261202", "-18.50", "TAR PACOTE", "10"), transacao("20261203", "-7.00", "TAR", "11")));
    // O numeric volta do banco sem os zeros do fim.
    expect(separarNovos(emOfx, ler(duas).map((m) => ({ ...m, valor: "-18.5" }))).map((m) => m.valor)).toEqual(["-7.00"]);
  });
});

describe("contaConfere", () => {
  it("tolera agência, zeros e dígito", () => {
    expect([contaConfere("0012345-6", "123456"), contaConfere("1234/12345-6", "12345-6"), contaConfere("12345", "12345-6")]).toEqual([true, true, true]);
  });
  it("aponta conta diferente, e não opina sem um dos números", () => {
    expect([contaConfere("99999-9", "12345-6"), contaConfere(null, "12345-6"), contaConfere("123456", "")]).toEqual([false, null, null]);
  });
});
