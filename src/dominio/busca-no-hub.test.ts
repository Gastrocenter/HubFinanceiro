import { describe, expect, it } from "vitest";
import { gruposDaBusca, gruposPermitidos, linkDasContas, textoDaBusca } from "./busca-no-hub";

describe("textoDaBusca", () => {
  it("tira espaços das pontas e junta os do meio", () => {
    expect(textoDaBusca("  Clínica   Exemplo ")).toBe("Clínica Exemplo");
  });

  it("recusa texto curto, longo demais ou que não é texto", () => {
    expect(textoDaBusca("a")).toBeNull();
    expect(textoDaBusca("   ")).toBeNull();
    expect(textoDaBusca("x".repeat(81))).toBeNull();
    expect(textoDaBusca(42)).toBeNull();
    expect(textoDaBusca(undefined)).toBeNull();
  });
});

describe("gruposPermitidos", () => {
  it("cada grupo segue a permissão da tela de destino", () => {
    expect(gruposPermitidos(["admin"])).toEqual({ profissionais: true, convenios: true, contas: true });
    expect(gruposPermitidos(["restrito"])).toEqual({ profissionais: false, convenios: false, contas: false });
  });
});

describe("linkDasContas", () => {
  it("abre na aba Todas, no mês e filtrado pela pessoa", () => {
    expect(linkDasContas("pagar", "Fornecedor & Cia", "2026-11-30")).toBe("/contas/pagar?mes=2026-11&aba=todas&fornecedor=Fornecedor+%26+Cia");
    expect(linkDasContas("receber", null, null)).toBe("/contas/receber?aba=todas");
  });
});

describe("gruposDaBusca", () => {
  it("monta os grupos na ordem e some com os vazios", () => {
    const grupos = gruposDaBusca({
      profissionais: [{ id: "p1", nome: "Profissional Exemplo", medico: true }],
      convenios: [],
      pessoas: [{ nome: "Fornecedor Exemplo", natureza: "pagar", contas: 3, mes: "2026-10" }],
      contas: [
        {
          id: "c1",
          natureza: "pagar",
          codigo_local: "HUB",
          numero: "7",
          fornecedor: "Fornecedor Exemplo",
          historico: "Aluguel",
          documento: null,
          vencimento: "2026-12-10",
          mes: "2026-12",
          valor: "1500.5",
        },
      ],
    });
    expect(grupos.map((g) => g.titulo)).toEqual(["Profissionais", "Fornecedores e clientes", "Contas"]);
    expect(grupos[0].achados[0]).toMatchObject({ rotulo: "Profissional Exemplo", detalhe: "Médico", href: "/medicos/p1" });
    expect(grupos[1].achados[0]).toMatchObject({ detalhe: "A pagar · 3 contas", href: "/contas/pagar?mes=2026-10&aba=todas&fornecedor=Fornecedor+Exemplo" });
    expect(grupos[2].achados[0].rotulo).toBe("Fornecedor Exemplo · HUB-7");
    expect(grupos[2].achados[0].detalhe).toContain("vence 10/12/2026");
    expect(grupos[2].achados[0].detalhe).toContain("Aluguel");
  });

  it("conta do ProDoctor mostra o número; profissional que não é médico diz Profissional", () => {
    const grupos = gruposDaBusca({
      profissionais: [{ id: "p2", nome: "Pessoa Exemplo", medico: false }],
      contas: [{ id: "c2", natureza: "receber", codigo_local: "1", numero: "123", fornecedor: null, historico: null, documento: null, vencimento: null, mes: null, valor: null }],
    });
    expect(grupos[0].achados[0].detalhe).toBe("Profissional");
    expect(grupos[1].achados[0]).toMatchObject({ rotulo: "nº 123", detalhe: "A receber", href: "/contas/receber?aba=todas" });
  });

  it("nada achado: nenhum grupo", () => {
    expect(gruposDaBusca({})).toEqual([]);
  });
});
