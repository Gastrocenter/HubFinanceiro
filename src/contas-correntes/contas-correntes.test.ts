import { describe, expect, it } from "vitest";
import { montarCartoes, planilhaDeMovimentos, tipoDaConta, type LinhaDoMovimento } from "./contas-correntes";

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

  it("a planilha de movimentos traz a saída negativa e diz o que fica fora do resultado", () => {
    const p = planilhaDeMovimentos("BB", [
      { id: 1, data_efetivacao: "2026-11-05", natureza: "pagar", numero: "9", categoria: "Aluguel", fornecedor: "X", forma_efetivacao: "PIX", valor: "10", fora: true, abaixo_da_linha: false, data_vencimento: null },
    ]);
    expect(p.linhas[0]).toEqual(["BB", "05/11/2026", "Saída", "9", "Aluguel", "X", "PIX", "-10,00", "Não (transferência ou caixa)"]);
  });
});
