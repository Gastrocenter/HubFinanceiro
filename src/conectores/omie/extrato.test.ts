import { describe, expect, it } from "vitest";
import { lerExtrato, lerExtratoDaConta, pedidoDoExtrato, type ExtratoDaConta, type RepositorioDoExtrato } from "./extrato";

// Retorno de exemplo no formato da documentação do ListarExtrato. Nomes e valores inventados.
const RESPOSTA = {
  nCodCC: 1000000001,
  nSaldoAnterior: 1000.5,
  nSaldoAtual: 650.25,
  nSaldoConciliado: 800,
  listaMovimentos: [
    { nCodLancamento: 0, cDesCliente: "SALDO ANTERIOR", dDataLancamento: "01/11/2026", nValorDocumento: 1000.5 },
    {
      nCodLancamento: 5551,
      dDataLancamento: "05/11/2026",
      nValorDocumento: 350.25,
      cNatureza: "P",
      cRazCliente: "Fornecedor Exemplo Ltda",
      cNumero: "NF 10",
      cDesCategoria: "Material de escritório",
      cOrigem: "OFXP",
      dDataConciliacao: "",
    },
    {
      nCodLancamento: "5552",
      dDataLancamento: "06/11/2026",
      nValorDocumento: "-120.00",
      cNatureza: "P",
      cDesCliente: "Tarifa",
      dDataConciliacao: "07/11/2026",
    },
    { nCodLancamento: 5553, dDataLancamento: "08/11/2026", nValorDocumento: 120, cNatureza: "R", cObservacoes: "Rendimento" },
  ],
};

describe("pedidoDoExtrato", () => {
  it("monta o pedido por conta corrente, com as datas no formato do Omie", () => {
    expect(pedidoDoExtrato("1000000001", "2026-11-01", "2026-11-30")).toEqual({
      nCodCC: 1000000001,
      dPeriodoInicial: "01/11/2026",
      dPeriodoFinal: "30/11/2026",
      cExibirApenasSaldo: "N",
    });
  });
});

describe("lerExtrato", () => {
  const extrato = lerExtrato(RESPOSTA);

  it("lê os saldos do cabeçalho em texto exato", () => {
    expect(extrato).toMatchObject({ saldoAnterior: "1000.5", saldoAtual: "650.25", saldoConciliado: "800" });
  });

  it("ignora a linha de saldo, sem código", () => {
    expect(extrato.movimentos.map((m) => m.codigoOmie)).toEqual(["5551", "5552", "5553"]);
  });

  it("pagamento vira saída quando o valor vem positivo; o sinal que vier é mantido", () => {
    expect(extrato.movimentos.map((m) => m.valor)).toEqual(["-350.25", "-120.00", "120"]);
  });

  it("histórico pelo cliente, depois pela observação; data e conciliação no formato ISO", () => {
    expect(extrato.movimentos[0]).toMatchObject({
      data: "2026-11-05",
      historico: "Fornecedor Exemplo Ltda",
      documento: "NF 10",
      origem: "OFXP",
      conciliadoNoOmieEm: null,
    });
    expect(extrato.movimentos[1]).toMatchObject({ historico: "Tarifa", conciliadoNoOmieEm: "2026-11-07" });
    expect(extrato.movimentos[2].historico).toBe("Rendimento");
  });

  it("resposta vazia ou sem lista não quebra", () => {
    expect(lerExtrato(undefined)).toEqual({ saldoAnterior: null, saldoAtual: null, saldoConciliado: null, movimentos: [] });
  });
});

describe("lerExtratoDaConta", () => {
  it("guarda o bruto antes de gravar os movimentos", async () => {
    const ordem: string[] = [];
    let gravado: ExtratoDaConta | null = null;
    const repositorio: RepositorioDoExtrato = {
      salvarLeitura: async (l) => {
        ordem.push(`bruto:${l.contaCorrente}:${l.de}:${l.ate}`);
        return "7";
      },
      gravarMovimentos: async (leituraId, _app, _conta, extrato) => {
        ordem.push(`movimentos:${leituraId}`);
        gravado = extrato;
      },
    };
    const cliente = { chamar: async (servico: string, call: string) => (servico === "financas/extrato" && call === "ListarExtrato" ? RESPOSTA : null) };

    const r = await lerExtratoDaConta({ cliente, repositorio, app: "stella", contaCorrente: "1000000001", de: "2026-11-01", ate: "2026-11-30" });

    expect(r).toEqual({ leituraId: "7", movimentos: 3 });
    expect(ordem).toEqual(["bruto:1000000001:2026-11-01:2026-11-30", "movimentos:7"]);
    expect(gravado!.movimentos).toHaveLength(3);
  });
});
