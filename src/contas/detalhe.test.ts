import { describe, expect, it } from "vitest";
import { montarDetalhe, type DetalheNoBanco } from "./detalhe";

const vazia: DetalheNoBanco = {
  natureza_da_conta: "pagar", historico: null, numero_documento: null, forma_efetivacao: "", conta: "", fatura: "0",
  num_repasse: "", percentual_taxa: "0.0000", parcela: null, parcelas: null,
};
const rotulos = (d: DetalheNoBanco) => montarDetalhe(d, []).dados.map((x) => `${x.rotulo}: ${x.valor}`);

describe("detalhe da conta no pop-up", () => {
  it("campo vazio ou zero não vira linha; a forma aparece sempre", () => {
    expect(montarDetalhe(vazia, [])).toEqual({ historico: null, dados: [{ rotulo: "Forma de pagamento", valor: "Não informada" }], ligadas: null });
  });

  it("mostra o que está preenchido", () => {
    expect(rotulos({ ...vazia, forma_efetivacao: "Boleto Bancário", conta: "Unicred (Matriz)", percentual_taxa: "2.5000", parcela: 1, parcelas: 3 })).toEqual([
      "Forma de pagamento: Boleto Bancário", "Banco ou caixa: Unicred (Matriz)", "Taxa do cartão: 2,5%", "Parcela: 1 de 3",
    ]);
    expect(rotulos({ ...vazia, natureza_da_conta: "receber", forma_efetivacao: "PIX", fatura: "812", percentual_taxa: "10" })).toEqual([
      "Forma de recebimento: Pix", "Fatura do convênio: 812", "Taxa do cartão: 10%",
    ]);
  });

  it("liga a taxa de cartão à venda, dos dois lados", () => {
    const venda = [{ numero: "10", valor: "150.00", data_vencimento: "2026-12-30" }];
    expect(montarDetalhe(vazia, venda).ligadas?.titulo).toBe("Venda que gerou esta taxa");
    const taxa = montarDetalhe({ ...vazia, natureza_da_conta: "receber" }, venda).ligadas;
    expect(taxa?.titulo).toBe("Taxa desta venda");
    expect(taxa?.contas[0]).toContain("30/12/2026");
  });
});
