import { describe, expect, it } from "vitest";
import { colunaDaConta, distribuirAcoes, fimDaSemana, type ContaEmAberto } from "./acoes";

const conta = (c: Partial<ContaEmAberto> & Pick<ContaEmAberto, "vencimento">): ContaEmAberto => ({
  id: Math.floor(Math.random() * 1e9),
  natureza: "pagar",
  valor: "100",
  categoria: "Pessoal",
  categoriaSlug: "pessoal",
  fornecedor: null,
  ...c,
});

describe("fimDaSemana e colunaDaConta: datas de borda (fuso de São Paulo já aplicado no hoje)", () => {
  it("a semana vai até domingo; num domingo, acaba hoje", () => {
    expect(fimDaSemana("2026-11-26")).toBe("2026-11-29"); // quinta → domingo
    expect(fimDaSemana("2026-11-29")).toBe("2026-11-29"); // domingo
    expect(fimDaSemana("2026-11-30")).toBe("2026-12-06"); // segunda, atravessa o mês
    expect(fimDaSemana("2026-12-31")).toBe("2027-01-03"); // atravessa o ano
  });

  it("vence ontem = vencido; hoje = vence hoje; até domingo = esta semana; depois, fora do quadro", () => {
    const hoje = "2026-11-30";
    expect(colunaDaConta("2026-11-29", hoje)).toBe("vencido");
    expect(colunaDaConta("2026-11-30", hoje)).toBe("hoje");
    expect(colunaDaConta("2026-12-01", hoje)).toBe("semana");
    expect(colunaDaConta("2026-12-06", hoje)).toBe("semana");
    expect(colunaDaConta("2026-12-07", hoje)).toBeNull();
  });

  it("num domingo, amanhã já é a próxima semana", () => {
    expect(colunaDaConta("2026-11-30", "2026-11-29")).toBeNull();
  });
});

describe("distribuirAcoes (issue 19)", () => {
  const hoje = "2026-11-30";
  const base = { hoje, aba: "todas" as const, corte: "5000" };

  it("agrupa as contas por natureza, coluna e mês do vencimento, com total exato e as maiores categorias", () => {
    const q = distribuirAcoes({
      ...base,
      contas: [
        conta({ vencimento: "2026-11-10", valor: "100.10", categoria: "Pessoal", categoriaSlug: "pessoal" }),
        conta({ vencimento: "2026-11-12", valor: "200", categoria: "Administrativo", categoriaSlug: "administrativo" }),
        conta({ vencimento: "2026-10-05", valor: "50" }),
        conta({ vencimento: "2026-11-30", valor: "70", natureza: "receber", categoria: "Consultas", categoriaSlug: "consultas" }),
      ],
    });
    expect(q.vencido.map((c) => [c.titulo, c.valor, c.detalhe])).toEqual([
      ["2 contas a pagar vencidas em nov/2026", "300.1", "Administrativo, Pessoal"],
      ["1 conta a pagar vencida em out/2026", "50", "Pessoal"],
    ]);
    expect(q.hoje.map((c) => c.titulo)).toEqual(["1 conta a receber vence hoje"]);
  });

  // O mês corrente e a comparação padrão não vão no endereço (issue 12): a tela de contas abre neles.
  it("o cartão abre a tela de contas com o mesmo filtro que somou o total", () => {
    const q = distribuirAcoes({
      ...base,
      contas: [
        conta({ vencimento: "2026-11-10" }),
        conta({ vencimento: "2026-11-30" }),
        conta({ vencimento: "2026-12-02" }),
      ],
    });
    expect(q.vencido[0].href).toBe("/contas/pagar?aba=todas&situacao=vencida");
    expect(q.hoje[0].href).toBe("/contas/pagar?aba=todas&de=2026-11-30&ate=2026-11-30&situacao=aberta");
    expect(q.semana[0].href).toBe("/contas/pagar?mes=2026-12&aba=todas&de=2026-12-01&ate=2026-12-06&situacao=aberta");
  });

  it("esta semana que atravessa o mês vira um cartão por mês, cada um com o seu período", () => {
    const q = distribuirAcoes({
      ...base,
      hoje: "2026-11-26",
      contas: [conta({ vencimento: "2026-11-28" }), conta({ vencimento: "2026-11-29" })],
    });
    expect(q.semana).toHaveLength(1);
    expect(q.semana[0].href).toContain("de=2026-11-27&ate=2026-11-29");
    const virada = distribuirAcoes({ ...base, contas: [conta({ vencimento: "2026-12-01" })] });
    expect(virada.semana[0].href).toContain("mes=2026-12");
  });

  it("conta acima do corte ganha cartão próprio e sai do agrupado", () => {
    const q = distribuirAcoes({
      ...base,
      contas: [
        conta({ vencimento: "2026-11-10", valor: "5000.01", fornecedor: "Fornecedor Grande", categoria: "Insumos", categoriaSlug: "insumos" }),
        conta({ vencimento: "2026-11-11", valor: "5000" }),
        conta({ vencimento: "2026-11-12", valor: "10" }),
      ],
    });
    // Maior valor primeiro.
    expect(q.vencido.map((c) => [c.titulo, c.valor])).toEqual([
      ["2 contas a pagar vencidas em nov/2026", "5010"],
      ["Conta a pagar vencida · Fornecedor Grande", "5000.01"],
    ]);
    expect(q.vencido[1].href).toBe("/contas/pagar?aba=todas&de=2026-11-10&ate=2026-11-10&situacao=vencida&fornecedor=Fornecedor+Grande");
    expect(q.vencido[0].acimaDoCorte).toBe(1);
  });

  it("tipo sem nada a fazer aparece como em dia, e não some", () => {
    const q = distribuirAcoes({
      ...base,
      contas: [],
      repasse: null,
      pendencias: 0,
      semCategoria: 0,
      sincronizacoesParadas: [],
    });
    expect([q.vencido, q.hoje, q.semana].flat()).toEqual([]);
    expect(q.em_dia.map((c) => c.titulo)).toEqual([
      "Contas a pagar em dia",
      "Contas a receber em dia",
      "Nenhum repasse no mês",
      "Nenhuma pendência aberta",
      "Todo item tem categoria",
      "Sincronizações em dia",
    ]);
  });

  it("os outros tipos de ação vão para a coluna certa", () => {
    const q = distribuirAcoes({
      ...base,
      contas: [],
      repasse: { mes: "2026-11", centavos: "33036290", titulos: 397 },
      pendencias: 9,
      semCategoria: 2,
      sincronizacoesParadas: ["Convênios"],
    });
    expect(q.vencido.map((c) => c.titulo)).toEqual(["Sincronização parada: Convênios"]);
    expect(q.hoje.map((c) => [c.titulo, c.href])).toEqual([
      ["9 pendências abertas", "/conferencia"],
      ["2 itens sem categoria", "/cadastros/categorias"],
    ]);
    expect(q.semana.map((c) => [c.titulo, c.texto, c.href])).toEqual([["Repasse de nov/2026", "R$ 330.362,90 em 397 títulos", "/repasses?mes=2026-11"]]);
  });

  it("cada cartão só aparece para quem pode abrir a tela dele (tipo ausente = sem permissão)", () => {
    const q = distribuirAcoes({ ...base, pendencias: 3 });
    expect([q.vencido, q.hoje, q.semana, q.em_dia].flat().map((c) => c.tipo)).toEqual(["pendencias"]);
  });
});
