import { describe, expect, it } from "vitest";
import { lerRegime, mediaDosUltimos, mesesDoDre, mesesParciais, montarDre, planilhaDoDre, validarTrocaDeGrupo, type GrupoDoDre, type LinhaDoDre } from "./dre";

const GRUPOS: GrupoDoDre[] = [
  { slug: "receita_operacional", nome: "Receita operacional", secao: "receita_operacional", ordem: 1 },
  { slug: "receitas_nao_operacionais", nome: "Receitas não operacionais", secao: "receita_nao_operacional", ordem: 2 },
  { slug: "custos_variaveis", nome: "Custos variáveis", secao: "custo_variavel", ordem: 3 },
  { slug: "despesas_variaveis", nome: "Despesas variáveis", secao: "despesa_variavel", ordem: 4 },
  { slug: "despesas_administrativas", nome: "Despesas administrativas", secao: "despesa", ordem: 5 },
  { slug: "despesa_com_pessoal", nome: "Despesa com pessoal", secao: "despesa", ordem: 6 },
  { slug: "investimento", nome: "Investimento", secao: "investimento", ordem: 12 },
  { slug: "retirada", nome: "Retirada", secao: "retirada", ordem: 14 },
  { slug: "transferencia", nome: "Transferência", secao: "fora", ordem: 15 },
];

const l = (x: Partial<LinhaDoDre>): LinhaDoDre => ({ mes: "2026-10", grupo: "receita_operacional", item: "Consultas", natureza: "receber", contas: 1, total: "0", ...x });

describe("mesesDoDre", () => {
  it("vai de outubro de 2026 até o mês escolhido, no máximo 12", () => {
    expect(mesesDoDre("2026-12")).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(mesesDoDre("2028-01")).toHaveLength(12);
    expect(mesesDoDre("2028-01")[0]).toBe("2027-02");
    expect(mesesDoDre("2026-05")).toEqual(["2026-05"]);
  });
});

describe("montarDre", () => {
  const meses = ["2026-10", "2026-11"];
  const linhas = [
    l({ total: "1000" }),
    l({ item: "Endoscopia", total: "500.50" }),
    l({ mes: "2026-11", total: "800" }),
    l({ grupo: "receita_operacional", item: "Consultas", natureza: "pagar", total: "50" }), // estorno: reduz a receita
    l({ grupo: "receitas_nao_operacionais", item: "Aluguel de sala", total: "100" }),
    l({ grupo: "custos_variaveis", item: "Repasse Honorários Médicos", natureza: "pagar", total: "300" }),
    l({ grupo: "despesas_variaveis", item: "Taxa de Cartão", natureza: "pagar", total: "20.25" }),
    l({ grupo: "despesas_administrativas", item: "Aluguel", natureza: "pagar", total: "400" }),
    l({ grupo: null, item: "Item novo", natureza: "pagar", total: "10" }),
    l({ grupo: "investimento", item: "Equipamentos", natureza: "pagar", total: "70" }),
    l({ grupo: "retirada", item: "Pró-labore", natureza: "pagar", total: "200" }),
    l({ grupo: "transferencia", item: "Transf", natureza: "pagar", total: "9999" }),
  ];
  const d = montarDre(linhas, GRUPOS, meses);

  it("dá o sinal pela seção: receita soma o que entra, despesa o que sai, e o lado contrário entra trocado", () => {
    expect(d.receitaOperacional).toEqual({ "2026-10": "1450.5", "2026-11": "800" });
  });

  it("calcula a margem de contribuição e os resultados como a planilha", () => {
    // 1450,50 − 300 − 20,25
    expect(d.margemDeContribuicao["2026-10"]).toBe("1130.25");
    expect(d.custosVariaveis["2026-10"]).toBe("300");
    expect(d.despesasVariaveis["2026-10"]).toBe("20.25");
    expect(d.despesasTotais["2026-10"]).toBe("400");
    // 1450,50 + 100 − 300 − 20,25 − 400 − 10 (sem grupo)
    expect(d.antesDoInvestimento["2026-10"]).toBe("820.25");
    expect(d.aposOInvestimento["2026-10"]).toBe("750.25");
    expect(d.aposARetirada["2026-10"]).toBe("550.25");
    expect(d.aposARetirada["2026-11"]).toBe("800");
  });

  it("o resultado final é o saldo de tudo o que não é transferência", () => {
    const saldo = linhas
      .filter((x) => x.grupo !== "transferencia" && x.mes === "2026-10")
      .reduce((s, x) => s + (x.natureza === "receber" ? 1 : -1) * Number(x.total), 0);
    expect(Number(d.aposARetirada["2026-10"])).toBeCloseTo(saldo, 2);
  });

  it("monta as linhas na ordem da planilha, com os itens dentro dos grupos e o sem grupo à parte", () => {
    expect(d.linhas.map((x) => x.chave)).toEqual([
      "receita_operacional", "receitas_nao_operacionais", "custos_variaveis", "despesas_variaveis",
      "margem", "margem-percentual", "despesas-totais", "despesas_administrativas", "despesa_com_pessoal",
      "sem-grupo", "antes-do-investimento", "investimento", "apos-o-investimento", "retirada", "apos-a-retirada",
    ]);
    const ro = d.linhas[0];
    expect(ro.tipo === "grupo" && ro.itens.map((i) => [i.rotulo, i.total])).toEqual([["Consultas", "1750"], ["Endoscopia", "500.5"]]);
    expect(d.itensSemGrupo).toBe(1);
    const pct = d.linhas[5];
    expect(pct.tipo === "percentual" && pct.valores["2026-10"]?.texto).toBe("77,9%");
  });

  it("sem item sem grupo, a linha não aparece", () => {
    expect(montarDre([l({ total: "1" })], GRUPOS, ["2026-10"]).linhas.some((x) => x.chave === "sem-grupo")).toBe(false);
  });

  it("a planilha tem uma linha por grupo, item e total, e uma coluna por mês mais o total", () => {
    const p = planilhaDoDre(d, "GASTROCENTER");
    expect(p.colunas).toHaveLength(4);
    expect(p.linhas[0]).toEqual(["RECEITA OPERACIONAL", "1450,50", "800,00", "2250,50"]);
    expect(p.linhas[1][0]).toBe("   Consultas");
  });
});

describe("mediaDosUltimos", () => {
  it("média em centavos dos últimos 3 meses, meio para longe do zero", () => {
    expect(mediaDosUltimos({ a: "1", b: "2", c: "3", d: "0.01" }, ["a", "b", "c", "d"])).toBe(167n);
    expect(mediaDosUltimos({ a: "-0.01", b: "-0.02" }, ["a", "b"])).toBe(-2n);
    expect(mediaDosUltimos({}, [])).toBeNull();
  });
});

describe("validarTrocaDeGrupo", () => {
  const grupos = [{ slug: "despesas_administrativas" }];
  it("aceita um grupo existente ou vazio (tira a ligação)", () => {
    expect(validarTrocaDeGrupo({ natureza: "pagar", item: "Aluguel", grupo: "despesas_administrativas" }, grupos)).toEqual({
      ok: true, natureza: "pagar", item: "Aluguel", grupo: "despesas_administrativas",
    });
    expect(validarTrocaDeGrupo({ natureza: "pagar", item: "Aluguel", grupo: "" }, grupos)).toMatchObject({ ok: true, grupo: null });
  });
  it("recusa natureza, item com sufixo de unidade e grupo inexistentes", () => {
    expect(validarTrocaDeGrupo({ natureza: "x", item: "Aluguel", grupo: "" }, grupos).ok).toBe(false);
    expect(validarTrocaDeGrupo({ natureza: "pagar", item: "Aluguel (STELLA)", grupo: "" }, grupos).ok).toBe(false);
    expect(validarTrocaDeGrupo({ natureza: "pagar", item: "Aluguel", grupo: "nao_existe" }, grupos).ok).toBe(false);
  });
});

describe("lerRegime", () => {
  it("caixa é o padrão; só 'competencia' troca", () => {
    expect(lerRegime(undefined)).toBe("caixa");
    expect(lerRegime("competencia")).toBe("competencia");
    expect(lerRegime("Competência")).toBe("caixa");
  });
});

describe("mesesParciais", () => {
  const producao = [
    { mes: "2026-09", procedimentos: 1446, semRepasse: 552 },
    { mes: "2026-10", procedimentos: 1359, semRepasse: 759 },
    { mes: "2026-11", procedimentos: 1260, semRepasse: 1044 },
    { mes: "2026-12", procedimentos: 1072, semRepasse: 0 },
  ];

  it("parcial é o mês a menos de três meses de hoje, com procedimento sem repasse", () => {
    // Em dez/2026: setembro já passou dos três meses; outubro e novembro não; dezembro não tem nada pendente.
    expect(mesesParciais(producao, "2026-12").map((p) => p.mes)).toEqual(["2026-10", "2026-11"]);
  });

  it("com o tempo, o mês deixa de ser parcial mesmo com procedimento sem repasse (parte nunca gera repasse)", () => {
    expect(mesesParciais(producao, "2027-02").map((p) => p.mes)).toEqual([]);
  });
});
