import { describe, expect, it } from "vitest";
import { encontrarCampo, interpretarAviso } from "./webhook";
import { tokenConfere } from "./token-do-webhook";

const chaves = { stella: "111", sabin: "222" };
const aviso = (topic: string, event: unknown, appKey = "111") => ({ messageId: "m1", topic, event, appKey, appHash: "h", origin: "omie-api" });

describe("interpretarAviso", () => {
  it("conta a pagar com código: consulta só ela, no app do appKey", () => {
    expect(interpretarAviso(aviso("Financas.ContaPagar.Alterado", { codigo_lancamento_omie: 987 }), chaves)).toEqual({
      app: "stella",
      topico: "Financas.ContaPagar.Alterado",
      mensagemId: "m1",
      acao: { tipo: "conta_pagar", modo: "consultar", codigo: "987" },
      movimentosDoTitulo: "987",
    });
  });

  it("baixa traz o título dentro de uma lista", () => {
    const r = interpretarAviso(aviso("Financas.ContaReceber.BaixaRealizada", [{ conta_a_receber: [{ codigo_lancamento_omie: 5 }] }], "222"), chaves);
    expect(r.app).toBe("sabin");
    expect(r.acao).toEqual({ tipo: "conta_receber", modo: "consultar", codigo: "5" });
    // A data e o valor da baixa só vêm dos movimentos (issue 28).
    expect(r.movimentosDoTitulo).toBe("5");
  });

  it("só aviso de título com código relê movimentos", () => {
    expect(interpretarAviso(aviso("Financas.ContaPagar.Alterado", {}), chaves).movimentosDoTitulo).toBeNull();
    expect(interpretarAviso(aviso("ClienteFornecedor.Alterado", { codigo_cliente_omie: 3 }), chaves).movimentosDoTitulo).toBeNull();
  });

  it("categoria e departamento relistam; conta corrente não vira conta a pagar", () => {
    expect(interpretarAviso(aviso("Geral.Categoria.Alterada", {}), chaves).acao).toEqual({ tipo: "categoria", modo: "listar" });
    expect(interpretarAviso(aviso("Geral.Departamento.Incluido", {}), chaves).acao).toEqual({ tipo: "departamento", modo: "listar" });
    expect(interpretarAviso(aviso("Financas.ContaCorrente.Alterado", {}), chaves).acao).toEqual({ tipo: "conta_corrente", modo: "listar" });
  });

  it("cliente sem código no evento relista o que mudou", () => {
    expect(interpretarAviso(aviso("ClienteFornecedor.Alterado", {}), chaves).acao).toEqual({ tipo: "cliente", modo: "listar" });
  });

  it("app desconhecido, tópico desconhecido e o aviso de teste não pedem nada", () => {
    expect(interpretarAviso(aviso("Financas.ContaPagar.Incluido", { codigo_lancamento_omie: 1 }, "999"), chaves)).toMatchObject({ app: null, acao: null });
    expect(interpretarAviso(aviso("Produto.Alterado", {}), chaves).acao).toBeNull();
    expect(interpretarAviso({ ping: "omie" }, chaves).acao).toBeNull();
    expect(interpretarAviso(null, chaves).acao).toBeNull();
  });
});

describe("encontrarCampo", () => {
  it("acha em qualquer profundidade e ignora vazio", () => {
    expect(encontrarCampo({ a: { b: [{ c: "" }, { c: 3 }] } }, "c")).toBe("3");
    expect(encontrarCampo({ a: 1 }, "c")).toBeNull();
  });
});

describe("tokenConfere", () => {
  const token = "um-token-bem-comprido-123";
  it("só o token certo passa", () => {
    expect(tokenConfere(token, token)).toBe(true);
    expect(tokenConfere("outro", token)).toBe(false);
    expect(tokenConfere(null, token)).toBe(false);
  });
  it("sem token configurado, ou curto demais, nada passa", () => {
    expect(tokenConfere("", undefined)).toBe(false);
    expect(tokenConfere("curto", "curto")).toBe(false);
  });
});
