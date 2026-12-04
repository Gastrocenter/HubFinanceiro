import { describe, expect, it } from "vitest";
import { montarCartoes, planilhaPgrERec, tipoDaConta, type LinhaDoMovimento } from "./contas-correntes";

const l = (x: Partial<LinhaDoMovimento>): LinhaDoMovimento => ({ conta: "Banco do Brasil", natureza: "receber", fora: false, abaixo_da_linha: false, contas: 1, total: "0", ...x });

describe("contas correntes", () => {
  it("separa banco, caixa e investimento pelo nome", () => {
    expect(tipoDaConta("Conta Caixa (Matriz)")).toBe("caixa");
    expect(tipoDaConta("Caixa Econômica Federal")).toBe("banco");
    expect(tipoDaConta("Unicred xInvestimentos (Filial)")).toBe("investimento");
    expect(tipoDaConta("Sem conta")).toBe("sem_conta");
  });

  it("o cartão mostra todo o movimento e o resultado sem transferência e abaixo da linha", () => {
    const [bb] = montarCartoes([
      l({ total: "100.10", contas: 2 }),
      l({ natureza: "pagar", total: "40" }),
      l({ natureza: "pagar", fora: true, total: "1000" }),
      l({ natureza: "pagar", abaixo_da_linha: true, total: "5" }),
    ]);
    expect(bb).toMatchObject({ entradas: "100.1", saidas: "1045", noResultado: "60.1", transferencias: "1000", contas: 5 });
  });

  it("os resultados das contas somam o realizado do mês", () => {
    const cartoes = montarCartoes([
      l({ total: "10" }), l({ conta: "Sicoob", natureza: "pagar", total: "3" }), l({ conta: "Sem conta", total: "1" }),
    ]);
    expect(cartoes.map((c) => c.conta).at(-1)).toBe("Sem conta");
    expect(cartoes.reduce((s, c) => s + Number(c.noResultado), 0)).toBe(8);
  });

  it("os movimentos saem no layout da aba PGR e REC, sem fornecedor", () => {
    const p = planilhaPgrERec([
      { id: 1, data_vencimento: "2026-09-30", data_efetivacao: "2026-10-05", natureza: "pagar", valor: "10.005", conta: "Banco do Brasil", item: "Aluguel", unidade: "stella", grupo: "Despesas administrativas", fora: false },
      { id: 2, data_vencimento: null, data_efetivacao: "2026-10-06", natureza: "receber", valor: "250", conta: "Sem conta", item: "Receitas Consultas", unidade: "sabin", grupo: "Receita operacional", fora: false },
    ]);
    expect(p.colunas).toEqual(["Vencimento", "Quitacao", "Valor PAGO", "Valor RECEBIDO", "Conta", "Plano de Contas", "Unidade Executante", "Mês Caixa", "Mês Vcto", "CUSTEIO", "ANO"]);
    expect(p.linhas).toEqual([
      ["30/09/2026", "05/10/2026", "10,01", "", "BANCO DO BRASIL", "ALUGUEL", "Stella Central", "10", "9", "DESPESAS ADMINISTRATIVAS", "2026"],
      ["", "06/10/2026", "", "250,00", "SEM CONTA", "RECEITAS CONSULTAS", "Albert Sabin", "10", "", "RECEITA OPERACIONAL", "2026"],
    ]);
  });
});
