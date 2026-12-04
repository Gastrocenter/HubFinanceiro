import { describe, expect, it, vi } from "vitest";
import { crc32, inflateRawSync } from "node:zlib";

vi.mock("server-only", () => ({}));
const { letrasDaColuna, montarXlsx, numeroDaColuna } = await import("./xlsx");

/** Lê de volta as entradas do zip pelos cabeçalhos locais, conferindo o CRC de cada uma. */
function deszipar(bytes: Uint8Array): Map<string, string> {
  const b = Buffer.from(bytes);
  const saida = new Map<string, string>();
  let i = 0;
  while (b.readUInt32LE(i) === 0x04034b50) {
    const crc = b.readUInt32LE(i + 14);
    const tamanho = b.readUInt32LE(i + 18);
    const nomeLen = b.readUInt16LE(i + 26);
    const extra = b.readUInt16LE(i + 28);
    const nome = b.subarray(i + 30, i + 30 + nomeLen).toString("utf8");
    const dados = inflateRawSync(b.subarray(i + 30 + nomeLen + extra, i + 30 + nomeLen + extra + tamanho));
    expect(crc32(dados)).toBe(crc);
    saida.set(nome, dados.toString("utf8"));
    i += 30 + nomeLen + extra + tamanho;
  }
  expect(b.readUInt32LE(b.length - 22)).toBe(0x06054b50);
  return saida;
}

describe("colunas", () => {
  it("converte letras e números nos dois sentidos", () => {
    expect(numeroDaColuna("A")).toBe(1);
    expect(numeroDaColuna("BJ")).toBe(62);
    expect(letrasDaColuna(62)).toBe("BJ");
    expect(letrasDaColuna(27)).toBe("AA");
    for (let n = 1; n < 200; n++) expect(numeroDaColuna(letrasDaColuna(n))).toBe(n);
  });
});

describe("montarXlsx", () => {
  it("gera um zip válido com as abas, as células na posição pedida e o texto escapado", () => {
    const arquivo = montarXlsx([
      { nome: "Cadastros", linhas: [{ linha: 6, coluna: "B", valores: ["F001", "Água & Luz <SA>", null, "Sim"] }] },
      { nome: "Config", linhas: [{ linha: 1, valores: ["Configurações"] }] },
    ]);
    const partes = deszipar(arquivo);
    expect([...partes.keys()]).toEqual([
      "[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml",
      "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml",
    ]);
    const aba = partes.get("xl/worksheets/sheet1.xml")!;
    expect(aba).toContain('<row r="6">');
    expect(aba).toContain('<c r="B6" t="inlineStr"><is><t xml:space="preserve">F001</t></is></c>');
    expect(aba).toContain("Água &amp; Luz &lt;SA&gt;");
    expect(aba).not.toContain('r="D6"'); // célula vazia não é gravada
    expect(aba).toContain('r="E6"');
    expect(partes.get("xl/workbook.xml")).toContain('name="Config"');
  });

  it("o mesmo conteúdo gera os mesmos bytes", () => {
    const aba = [{ nome: "A", linhas: [{ linha: 1, valores: ["x"] }] }];
    expect(Buffer.from(montarXlsx(aba)).equals(Buffer.from(montarXlsx(aba)))).toBe(true);
  });
});
