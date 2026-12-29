import { describe, expect, it } from "vitest";
import { contasDoMesmoValor, diasEntre, palavrasDoNome, sugerirPares, type ContaCandidata, type LinhaDoExtrato } from "./sugerir-par";

// Fixtures anonimizadas: nomes e valores inventados.
const linha = (id: string, data: string, valor: string, historico: string): LinhaDoExtrato => ({ id, data, valor, historico });
const conta = (id: string, data: string, valor: string, nome: string, descricao = ""): ContaCandidata => ({ id, data, valor, nome, descricao });

describe("palavrasDoNome", () => {
  it("tira acento, palavras do banco, números e palavras curtas", () => {
    expect([...palavrasDoNome("LIQ BOLETO Distribuidora Hospitalar Ltda 12345")]).toEqual(["DISTRIBUIDORA", "HOSPITALAR"]);
    expect([...palavrasDoNome("PIX ENVIADO - Energia São João")]).toEqual(["ENERGIA", "SAO", "JOAO"]);
  });
});

describe("diasEntre", () => {
  it("conta dias corridos nos dois sentidos, atravessando o mês", () => {
    expect(diasEntre("2026-10-30", "2026-11-02")).toBe(3);
    expect(diasEntre("2026-11-02", "2026-10-30")).toBe(3);
  });
});

describe("sugerirPares", () => {
  it("casa valor igual e nome no histórico com confiança alta", () => {
    const s = sugerirPares(
      [linha("e1", "2026-11-10", "-1650.00", "LIQ BOLETO NUVEM SISTEMAS")],
      [conta("c1", "2026-11-08", "-1650.00", "Nuvem Sistemas Ltda"), conta("c2", "2026-11-10", "-1650.00", "Outro Fornecedor")],
    );
    expect(s.get("e1")).toMatchObject({ contaId: "c1", confianca: "alta", nomeBate: true, diasDeDiferenca: 2 });
  });

  it("não casa sentidos opostos: saída do banco nunca é conta a receber", () => {
    const s = sugerirPares([linha("e1", "2026-11-10", "-500.00", "PIX Fulano")], [conta("c1", "2026-11-10", "500.00", "Fulano")]);
    expect(s.size).toBe(0);
  });

  it("ignora conta fora da janela de dias", () => {
    const s = sugerirPares([linha("e1", "2026-11-20", "300.00", "TED Plano Alfa")], [conta("c1", "2026-11-10", "300.00", "Plano Alfa")]);
    expect(s.size).toBe(0);
  });

  it("valor igual em centavos, mesmo escrito diferente", () => {
    const s = sugerirPares([linha("e1", "2026-11-10", "300.5", "TED Plano Alfa")], [conta("c1", "2026-11-11", "300.50", "Plano Alfa")]);
    expect(s.get("e1")?.contaId).toBe("c1");
  });

  it("única conta do valor, perto, sem nome no histórico: alta; longe: média", () => {
    const perto = sugerirPares([linha("e1", "2026-11-10", "-129.90", "TAR PACOTE")], [conta("c1", "2026-11-11", "-129.90", "Banco X")]);
    expect(perto.get("e1")).toMatchObject({ confianca: "alta", nomeBate: false });
    const longe = sugerirPares([linha("e1", "2026-11-10", "-129.90", "TAR PACOTE")], [conta("c1", "2026-11-14", "-129.90", "Banco X")]);
    expect(longe.get("e1")?.confianca).toBe("media");
  });

  it("duas contas do mesmo valor sem nome: sugere a de data mais próxima, com confiança média", () => {
    const s = sugerirPares(
      [linha("e1", "2026-11-10", "-2400.00", "PIX 0001")],
      [conta("c1", "2026-11-13", "-2400.00", "Contábil A"), conta("c2", "2026-11-11", "-2400.00", "Contábil B")],
    );
    expect(s.get("e1")).toMatchObject({ contaId: "c2", confianca: "media" });
  });

  it("cada conta serve a uma linha só; a outra linha fica sem sugestão", () => {
    const s = sugerirPares(
      [linha("e1", "2026-11-10", "-900.00", "TED Ciclano"), linha("e2", "2026-11-10", "-900.00", "TED Beltrano")],
      [conta("c1", "2026-11-10", "-900.00", "Ciclano")],
    );
    expect(s.get("e1")?.contaId).toBe("c1");
    expect(s.has("e2")).toBe(false);
  });

  it("linha e conta zeradas não viram par", () => {
    expect(sugerirPares([linha("e1", "2026-11-10", "0.00", "x")], [conta("c1", "2026-11-10", "0", "x")]).size).toBe(0);
  });
});

describe("contasDoMesmoValor", () => {
  it("só o mesmo valor e sentido, das mais próximas para as mais longe", () => {
    const l = linha("e1", "2026-11-10", "-80.00", "x");
    const r = contasDoMesmoValor(l, [
      conta("c1", "2026-11-25", "-80.00", "A"),
      conta("c2", "2026-11-09", "-80", "B"),
      conta("c3", "2026-11-10", "80.00", "C"),
      conta("c4", "2026-11-10", "-80.01", "D"),
    ]);
    expect(r.map((c) => c.id)).toEqual(["c2", "c1"]);
  });
});
