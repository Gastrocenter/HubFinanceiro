import { describe, expect, it } from "vitest";
import { etapaDaConta, type ContaParaEtapa } from "./etapa";

const aberta = (omie: ContaParaEtapa["omie"]): ContaParaEtapa => ({ situacao: "aberta", efetivacao: "", omie });

describe("etapaDaConta: situação e Omie numa coluna só", () => {
  it("no caminho do Omie, vale o estado dele, com o detalhe", () => {
    expect(etapaDaConta(aberta({ estado: "esperando", chave: "PD-X-1-1", valor: "10.00", falta: null }), "Pago")).toMatchObject({
      rotulo: "Esperando aprovação",
      tom: "info",
      ordem: 0,
    });
    expect(
      etapaDaConta(aberta({ estado: "devolvida", chave: "k", valor: "1", motivo: "Valor errado", decisao: "Devolvida por Ana" }), "Pago"),
    ).toMatchObject({ rotulo: "Devolvida", tom: "erro", detalhe: "Motivo: Valor errado · Devolvida por Ana" });
    expect(etapaDaConta(aberta({ estado: "bloqueada", motivo: "Sem categoria no Omie" }), "Pago")).toMatchObject({
      tom: "atencao",
      detalhe: "Sem categoria no Omie",
    });
    expect(etapaDaConta(aberta({ estado: "aprovada", app: "stella", decisao: "Aprovada por Ana" }), "Pago")).toMatchObject({
      rotulo: "Aprovada",
      detalhe: "Aprovada por Ana",
    });
    expect(etapaDaConta(aberta({ estado: "aprovada", app: "stella" }), "Pago")).toMatchObject({ rotulo: "Pronta", detalhe: null });
    expect(etapaDaConta(aberta({ estado: "enviada", chave: "k", pagoEm: null }), "Pago")).toMatchObject({ rotulo: "No Omie", paga: false });
  });

  it("paga no Omie: a data do Omie, e conta como paga", () => {
    expect(etapaDaConta(aberta({ estado: "enviada", chave: "k", pagoEm: "2027-01-10" }), "Pago")).toEqual({
      rotulo: "Pago no Omie",
      tom: "sucesso",
      detalhe: "em 10/01/2027",
      ordem: 9,
      paga: true,
    });
  });

  it("paga no ProDoctor depois do corte vai ao Omie sem aprovação: pronta, com a data do pagamento", () => {
    expect(etapaDaConta({ situacao: "efetivada", efetivacao: "2027-01-05", omie: { estado: "aprovada", app: "stella" } }, "Pago")).toMatchObject({
      rotulo: "Pronta",
      detalhe: "Pago no ProDoctor em 05/01/2027",
      paga: true,
    });
  });

  it("fora do Omie, vale a situação no ProDoctor", () => {
    expect(etapaDaConta({ situacao: "efetivada", efetivacao: "2026-12-10", omie: { estado: "fora" } }, "Recebido")).toMatchObject({
      rotulo: "Recebido em 10/12/2026",
      tom: "sucesso",
      detalhe: "Não vai ao Omie",
      paga: true,
    });
    expect(etapaDaConta({ situacao: "vencida", efetivacao: "", omie: { estado: "desconhecida" } }, "Pago")).toMatchObject({
      rotulo: "Vencida",
      tom: "erro",
      detalhe: null,
    });
    expect(etapaDaConta(aberta({ estado: "fora" }), "Pago")).toMatchObject({ rotulo: "Em aberto", tom: "neutro" });
  });

  it("a ordem segue o fluxo: decidir, corrigir, enviar, no Omie, em aberto fora do Omie, pago", () => {
    const ordem = (o: ContaParaEtapa) => etapaDaConta(o, "Pago").ordem;
    const fluxo = [
      aberta({ estado: "esperando", chave: "k", valor: "1", falta: null }),
      aberta({ estado: "devolvida", chave: "k", valor: "1", motivo: null, decisao: null }),
      aberta({ estado: "bloqueada", motivo: "x" }),
      aberta({ estado: "erro", app: "stella", erro: "x" }),
      aberta({ estado: "mudou", app: "stella", chave: "k" }),
      aberta({ estado: "aprovada", app: "stella" }),
      aberta({ estado: "enviada", chave: "k", pagoEm: null }),
      { situacao: "vencida", efetivacao: "", omie: { estado: "fora" } } as ContaParaEtapa,
      aberta({ estado: "fora" }),
      aberta({ estado: "enviada", chave: "k", pagoEm: "2027-01-10" }),
    ].map(ordem);
    expect(fluxo).toEqual([...fluxo].sort((a, b) => a - b));
  });
});
