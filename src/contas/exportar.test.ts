import { describe, expect, it } from "vitest";
import { montarCsv } from "@/omie/planilhas";
import type { LinhaDeConta } from "./consultar-contas";
import { planilhaDeContas } from "./exportar";

const linha = (l: Partial<LinhaDeConta>): LinhaDeConta => ({
  id: 1,
  codigo_local: "1",
  numero: "10",
  data_inclusao: "2026-11-01",
  data_vencimento: "2026-11-10",
  data_efetivacao: null,
  situacao: "PAGAR",
  vencida: false,
  fornecedor: "Cemig",
  categoria_id: 1,
  categoria: "Energia",
  categoria_slug: "energia",
  item: "Energia elétrica",
  valor: "1234.565",
  efetivado: "0",
  ...l,
});

describe("planilhaDeContas", () => {
  it("uma linha por conta, na mesma ordem, com datas dd/mm/aaaa e valor com vírgula", () => {
    const p = planilhaDeContas(
      [linha({}), linha({ id: 2, situacao: "PAGA", data_efetivacao: "2026-11-09", efetivado: "10" }), linha({ id: 3, vencida: true, fornecedor: null })],
      "pagar",
    );
    expect(p.colunas).toEqual(["Vencimento", "Entrada", "Pagamento", "Número", "Fornecedor", "Categoria", "Item", "Valor", "Valor pago", "Situação"]);
    expect(p.linhas).toEqual([
      ["10/11/2026", "01/11/2026", "", "10", "Cemig", "Energia", "Energia elétrica", "1234,57", "0,00", "Em aberto"],
      ["10/11/2026", "01/11/2026", "09/11/2026", "10", "Cemig", "Energia", "Energia elétrica", "1234,57", "10,00", "Paga"],
      ["10/11/2026", "01/11/2026", "", "10", "", "Energia", "Energia elétrica", "1234,57", "0,00", "Vencida"],
    ]);
  });

  it("a receber usa cliente e recebimento, e o CSV abre no Excel (BOM e ponto e vírgula)", () => {
    const p = planilhaDeContas([linha({ situacao: "RECEBIDA", fornecedor: "Unimed; JF" })], "receber");
    expect(p.colunas).toContain("Cliente");
    expect(p.linhas[0].at(-1)).toBe("Recebida");
    const csv = montarCsv(p);
    expect(csv.startsWith("﻿Vencimento;")).toBe(true);
    expect(csv).toContain('"Unimed; JF"');
  });
});
