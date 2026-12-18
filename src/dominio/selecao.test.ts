import { describe, expect, it } from "vitest";
import { hojeEmSaoPaulo, lerSelecao, levarSelecao, mesesDoControle, mudarSelecao, paraQuery, comparacaoDoMes } from "./selecao";

const hoje = "2026-11-26";

describe("hojeEmSaoPaulo", () => {
  it("usa o dia de São Paulo, não o de UTC", () => {
    // 02:30 UTC de 1º/dez ainda é 23:30 de 30/nov em São Paulo (UTC-3).
    expect(hojeEmSaoPaulo(new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
    expect(hojeEmSaoPaulo(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12-01");
  });
});


describe("lerSelecao", () => {
  it("endereço vazio: mês corrente, comparado com o anterior, na aba Stella Central", () => {
    expect(lerSelecao({}, hoje)).toEqual({ mes: "2026-11", comparar: "2026-10", aba: "stella" });
  });

  it("o mês corrente é o de São Paulo: 23h de 31/12 em São Paulo (02h de 1º/1 em UTC) ainda é dezembro", () => {
    expect(lerSelecao({}, hojeEmSaoPaulo(new Date("2027-01-01T02:00:00Z"))).mes).toBe("2026-12");
  });

  it("lê mês, comparação e aba do endereço", () => {
    expect(lerSelecao({ mes: "2026-08", comparar: "2025-12", aba: "todas" }, hoje)).toEqual({
      mes: "2026-08",
      comparar: "2025-12",
      aba: "todas",
    });
  });

  it("sem comparação, compara com o mês anterior ao escolhido, inclusive na virada do ano", () => {
    expect(lerSelecao({ mes: "2026-01" }, hoje).comparar).toBe("2025-12");
  });

  it("valor inválido cai no padrão, campo a campo", () => {
    expect(lerSelecao({ mes: "2026-13", comparar: "out/2026", aba: "tni" }, hoje)).toEqual({
      mes: "2026-11",
      comparar: "2026-10",
      aba: "stella",
    });
    expect(lerSelecao({ mes: "2026-8" }, hoje).mes).toBe("2026-11");
  });

  it("comparar o mês com ele mesmo cai no mês anterior", () => {
    expect(lerSelecao({ mes: "2026-09", comparar: "2026-09" }, hoje).comparar).toBe("2026-08");
  });

  it("aceita URLSearchParams e, com o parâmetro repetido, vale o primeiro", () => {
    expect(lerSelecao(new URLSearchParams("mes=2026-07&mes=2026-06&aba=sabin"), hoje)).toMatchObject({ mes: "2026-07", aba: "sabin" });
  });
});

describe("mudarSelecao", () => {
  it("troca a aba e mantém o resto do endereço", () => {
    expect(mudarSelecao("mes=2026-08&situacao=aberta", { aba: "todas" }, hoje)).toBe("mes=2026-08&situacao=aberta&aba=todas");
  });

  it("o padrão sai do endereço", () => {
    expect(mudarSelecao("mes=2026-08&aba=todas", { mes: "2026-11", aba: "stella" }, hoje)).toBe("");
  });

  it("trocar o mês tira o período de / até, que valia dentro do mês anterior", () => {
    expect(mudarSelecao("de=2026-11-03&ate=2026-11-05&data=entrada", { mes: "2026-10" }, hoje)).toBe("data=entrada&mes=2026-10");
  });

  it("uma comparação escolhida fica ao trocar o mês, menos quando vira o próprio mês", () => {
    expect(mudarSelecao("comparar=2026-01", { mes: "2026-10" }, hoje)).toBe("comparar=2026-01&mes=2026-10");
    expect(mudarSelecao("comparar=2026-10", { mes: "2026-10" }, hoje)).toBe("mes=2026-10");
  });

  it("comparação igual ao mês anterior é o padrão e não vai para o endereço", () => {
    expect(mudarSelecao("mes=2026-08", { comparar: "2026-07" }, hoje)).toBe("mes=2026-08");
  });
});

describe("levarSelecao", () => {
  it("leva mês, comparação e aba do endereço atual para o link de outra tela", () => {
    expect(levarSelecao("/repasses", "mes=2026-08&aba=todas&situacao=aberta&categoria=imposto")).toBe("/repasses?mes=2026-08&aba=todas");
  });

  it("não mexe no que o link já traz", () => {
    expect(levarSelecao("/conferencia?estado=resolvida", "comparar=2026-01")).toBe("/conferencia?estado=resolvida&comparar=2026-01");
    expect(levarSelecao("/receita?mes=2026-05", "mes=2026-08")).toBe("/receita?mes=2026-05");
  });

  it("sem seleção no endereço atual, o link fica como está", () => {
    expect(levarSelecao("/dashboard", "de=2026-11-01")).toBe("/dashboard");
  });
});

describe("mesesDoControle", () => {
  it("o período oferece os 12 meses anteriores ao corrente, o corrente e os 2 seguintes, do mais novo ao mais velho", () => {
    const { periodo } = mesesDoControle({ mes: "2026-11", comparar: "2026-10", aba: "stella" }, hoje);
    expect(periodo).toHaveLength(15);
    expect(periodo.slice(0, 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
    expect(periodo.at(-1)).toBe("2025-11");
  });

  it("um mês escolhido fora da lista entra nela, e a comparação nunca oferece o próprio mês", () => {
    const { periodo, comparar } = mesesDoControle({ mes: "2024-03", comparar: "2023-01", aba: "stella" }, hoje);
    expect(periodo).toContain("2024-03");
    expect(comparar).toContain("2023-01");
    expect(comparar).not.toContain("2024-03");
    expect(comparar).toEqual([...comparar].sort().reverse());
  });
});

describe("paraQuery", () => {
  it("o searchParams do Next vira query string, com parâmetros repetidos", () => {
    expect(paraQuery({ mes: "2026-08", categoria: ["imposto", "pessoal"], vazio: undefined })).toBe("mes=2026-08&categoria=imposto&categoria=pessoal");
  });
});

describe("comparacaoDoMes: contra o que comparar um número de outro mês (issue 15)", () => {
  const hoje = "2026-11-26";
  it("sem escolha no endereço, o mês anterior ao do número", () => {
    expect(comparacaoDoMes({}, "2026-10", hoje)).toBe("2026-09");
  });
  it("a comparação escolhida no endereço vale quando o mês do endereço é o do número", () => {
    expect(comparacaoDoMes({ mes: "2026-10", comparar: "2026-03" }, "2026-10", hoje)).toBe("2026-03");
    // Sem mês no endereço, o mês da seleção é o corrente.
    expect(comparacaoDoMes({ comparar: "2026-03" }, "2026-11", hoje)).toBe("2026-03");
  });
  it("escolhida para outro mês, não vale: o número compara com o mês anterior a ele", () => {
    expect(comparacaoDoMes({ mes: "2026-08", comparar: "2026-07" }, "2026-11", hoje)).toBe("2026-10");
    expect(comparacaoDoMes({ comparar: "2026-03" }, "2026-10", hoje)).toBe("2026-09");
  });
});
