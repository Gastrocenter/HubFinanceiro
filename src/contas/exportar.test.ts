import { describe, expect, it } from "vitest";
import { montarCsv } from "@/omie/planilhas";
import type { LinhaDeConta } from "./consultar-contas";
import { COLUNAS_DO_PRODOCTOR, planilhaDeContas, type DetalheDaConta } from "./exportar";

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
  item: "Energia Elétrica",
  valor: "1234.565",
  efetivado: "0",
  baixa_pelo_omie: false,
  ...l,
});

const detalhe: DetalheDaConta = {
  codigoLocal: "1",
  local: "GASTROCENTER - CENTRO MÉDICO STELLA CENTRAL",
  grupo: "Energia Elétrica (STELLA)",
  forma: "PIX",
  conta: "Banco do Brasil",
  documento: "",
};

describe("planilhaDeContas (layout do relatório do ProDoctor)", () => {
  it("tem as colunas do relatório, na mesma ordem", () => {
    expect(planilhaDeContas([], "pagar").colunas).toEqual([
      "codigo_localprodoctor", "localprodoctor", "tipo_de_contas", "grupo_receitas_despesas", "data_vencimento", "historico",
      "fornecedor_credor", "forma_de_efetivacao", "cheque", "banco", "valor", "numerodocumento",
    ]);
    expect(COLUNAS_DO_PRODOCTOR).toHaveLength(12);
  });

  it("a pagar sai negativo; paga pelo valor efetivado; o tipo segue a situação", () => {
    const p = planilhaDeContas(
      [linha({}), linha({ id: 2, situacao: "PAGA", data_efetivacao: "2026-11-09", efetivado: "100.10" })],
      "pagar",
      new Map([[1, detalhe], [2, detalhe]]),
    );
    expect(p.linhas).toEqual([
      ["1", detalhe.local, "CONTAS A PAGAR", "Energia Elétrica (STELLA)", "10/11/2026", "", "Cemig", "PIX", "", "Banco do Brasil", "-1234,57", ""],
      ["1", detalhe.local, "CONTAS PAGAS", "Energia Elétrica (STELLA)", "10/11/2026", "", "Cemig", "PIX", "", "Banco do Brasil", "-100,10", ""],
    ]);
  });

  it("a receber sai positivo; o histórico nunca vai; paciente continua só 'Paciente'", () => {
    const p = planilhaDeContas([linha({ situacao: "RECEBIDA", efetivado: "250", fornecedor: "Paciente" })], "receber");
    expect(p.linhas[0][2]).toBe("CONTAS RECEBIDAS");
    expect(p.linhas[0][5]).toBe("");
    expect(p.linhas[0][6]).toBe("Paciente");
    expect(p.linhas[0][10]).toBe("250,00");
    // Sem o detalhe, cai no que a tabela tem.
    expect(p.linhas[0][3]).toBe("Energia Elétrica");
  });

  it("o CSV abre no Excel (BOM e ponto e vírgula)", () => {
    const csv = montarCsv(planilhaDeContas([linha({ fornecedor: "Unimed; JF" })], "receber"));
    expect(csv.startsWith("﻿codigo_localprodoctor;localprodoctor;")).toBe(true);
    expect(csv).toContain('"Unimed; JF"');
  });
});
