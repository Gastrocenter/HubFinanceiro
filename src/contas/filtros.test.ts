import { describe, expect, it } from "vitest";
import { alternar, comFiltros, comPeriodo, filtrosLigados, filtrosParaBusca, lerFiltros, type FiltrosDeContas } from "./filtros";

const hoje = "2026-11-26";
const padrao: FiltrosDeContas = {
  mes: "2026-11",
  comparar: "2026-10",
  aba: "stella",
  de: "2026-11-01",
  ate: "2026-11-30",
  tipoDeData: "vencimento",
  situacoes: [],
  categorias: [],
  fornecedor: null,
  aprovacao: null,
  resumo: false,
};

describe("lerFiltros", () => {
  it("endereço vazio: aba Stella Central, este mês, por vencimento, sem outros filtros", () => {
    expect(lerFiltros({}, hoje)).toEqual(padrao);
  });

  it("lê todos os filtros do endereço", () => {
    expect(
      lerFiltros(
        {
          mes: "2026-10",
          comparar: "2026-04",
          aba: "sabin",
          de: "2026-10-05",
          ate: "2026-10-09",
          data: "efetivacao",
          situacao: ["aberta", "vencida"],
          categoria: ["imposto", "taxa-de-cartao"],
          fornecedor: "Unimed",
          aprovacao: "erro",
          resumo: "1",
        },
        hoje,
      ),
    ).toEqual({
      mes: "2026-10",
      comparar: "2026-04",
      aba: "sabin",
      de: "2026-10-05",
      ate: "2026-10-09",
      tipoDeData: "efetivacao",
      situacoes: ["aberta", "vencida"],
      categorias: ["imposto", "taxa-de-cartao"],
      fornecedor: "Unimed",
      aprovacao: "erro",
      resumo: true,
    });
  });

  it("valor inválido cai no padrão, campo a campo", () => {
    expect(lerFiltros({ aba: "tni", data: "pagamento", fornecedor: "   ", resumo: "sim" }, hoje)).toEqual(padrao);
  });

  it("um dia só: de e até iguais", () => {
    expect(lerFiltros({ de: "2026-11-05", ate: "2026-11-05" }, hoje)).toMatchObject({ de: "2026-11-05", ate: "2026-11-05" });
  });

  it("período inválido, incompleto ou invertido cai inteiro em este mês", () => {
    for (const p of [
      { de: "2026-02-30", ate: "2026-03-10" },
      { de: "05/11/2026", ate: "2026-11-10" },
      { de: "2026-11-05" },
      { ate: "2026-11-05" },
      { de: "2026-11-10", ate: "2026-11-05" },
    ]) {
      expect(lerFiltros(p, hoje)).toMatchObject({ de: "2026-11-01", ate: "2026-11-30" });
    }
  });

  it("situação: ignora as inválidas e as repetidas, e guarda numa ordem fixa", () => {
    expect(lerFiltros({ situacao: ["vencida", "paga", "aberta", "vencida"] }, hoje).situacoes).toEqual(["aberta", "vencida"]);
    expect(lerFiltros({ situacao: "efetivada" }, hoje).situacoes).toEqual(["efetivada"]);
    expect(lerFiltros({ situacao: "xyz" }, hoje).situacoes).toEqual([]);
  });

  it("categorias: aceita várias, sem vazias nem repetidas", () => {
    expect(lerFiltros({ categoria: ["imposto", " ", "imposto", " pessoal "] }, hoje).categorias).toEqual(["imposto", "pessoal"]);
  });

  it("com o mesmo parâmetro repetido num campo de valor único, vale o primeiro", () => {
    expect(lerFiltros({ aba: ["todas", "sabin"], fornecedor: ["Unimed", "Outro"] }, hoje)).toMatchObject({
      aba: "todas",
      fornecedor: "Unimed",
    });
  });

  it("apara o fornecedor", () => {
    expect(lerFiltros({ fornecedor: "  Unimed  " }, hoje).fornecedor).toBe("Unimed");
  });

  it("o período padrão é o mês inteiro escolhido no controle comum (issue 12)", () => {
    expect(lerFiltros({ mes: "2026-08" }, hoje)).toMatchObject({ mes: "2026-08", comparar: "2026-07", de: "2026-08-01", ate: "2026-08-31" });
  });

  it("de / até só estreitam dentro do mês escolhido; fora dele, vale o mês inteiro", () => {
    expect(lerFiltros({ mes: "2026-08", de: "2026-08-10", ate: "2026-08-12" }, hoje)).toMatchObject({ de: "2026-08-10", ate: "2026-08-12" });
    for (const p of [
      { mes: "2026-08", de: "2026-07-30", ate: "2026-08-05" },
      { mes: "2026-08", de: "2026-08-30", ate: "2026-09-02" },
    ]) {
      expect(lerFiltros(p, hoje)).toMatchObject({ de: "2026-08-01", ate: "2026-08-31" });
    }
  });

  it("link antigo, sem mês e com de / até (issue 11): o mês é o da data final, e o número não muda", () => {
    expect(lerFiltros({ de: "2026-10-01", ate: "2026-10-31" }, hoje)).toMatchObject({
      mes: "2026-10",
      comparar: "2026-09",
      de: "2026-10-01",
      ate: "2026-10-31",
    });
    expect(lerFiltros({ de: "2026-10-05", ate: "2026-10-05" }, hoje)).toMatchObject({ mes: "2026-10", de: "2026-10-05", ate: "2026-10-05" });
  });

  it("o padrão de período acompanha o hoje injetado", () => {
    expect(lerFiltros({}, "2027-01-03")).toMatchObject({ de: "2027-01-01", ate: "2027-01-31" });
  });

  it("aceita URLSearchParams", () => {
    const busca = new URLSearchParams("aba=todas&situacao=aberta&situacao=vencida");
    expect(lerFiltros(busca, hoje)).toMatchObject({ aba: "todas", situacoes: ["aberta", "vencida"] });
  });
});

describe("filtrosParaBusca", () => {
  it("o padrão vira endereço vazio", () => {
    expect(filtrosParaBusca(padrao, hoje)).toBe("");
  });

  it("só escreve o que difere do padrão", () => {
    expect(filtrosParaBusca({ ...padrao, aba: "todas", categorias: ["imposto", "pessoal"] }, hoje)).toBe(
      "aba=todas&categoria=imposto&categoria=pessoal",
    );
  });

  it("escreve o mês e a comparação fora do padrão, antes dos outros filtros", () => {
    expect(filtrosParaBusca({ ...padrao, mes: "2026-08", comparar: "2026-01", de: "2026-08-01", ate: "2026-08-31" }, hoje)).toBe(
      "mes=2026-08&comparar=2026-01",
    );
    expect(filtrosParaBusca({ ...padrao, mes: "2026-08", comparar: "2026-07", de: "2026-08-01", ate: "2026-08-31" }, hoje)).toBe("mes=2026-08");
  });

  it("escreve o período inteiro quando ele não é o mês todo", () => {
    expect(filtrosParaBusca({ ...padrao, de: "2026-11-05", ate: "2026-11-05" }, hoje)).toBe("de=2026-11-05&ate=2026-11-05");
  });

  it("ida e volta: ler o que foi escrito devolve os mesmos filtros", () => {
    const filtros: FiltrosDeContas = {
      mes: "2026-10",
      comparar: "2026-03",
      aba: "sabin",
      de: "2026-10-05",
      ate: "2026-10-20",
      tipoDeData: "entrada",
      situacoes: ["efetivada"],
      categorias: ["repasse-tni"],
      fornecedor: "Fornecedor & Cia",
      aprovacao: "bloqueada",
      resumo: true,
    };
    const busca = filtrosParaBusca(filtros, hoje);
    expect(busca).toBe(
      "mes=2026-10&comparar=2026-03&aba=sabin&de=2026-10-05&ate=2026-10-20&data=entrada&situacao=efetivada&categoria=repasse-tni&fornecedor=Fornecedor+%26+Cia&aprovacao=bloqueada&resumo=1",
    );
    expect(lerFiltros(new URLSearchParams(busca), hoje)).toEqual(filtros);
  });
});

describe("filtrosLigados", () => {
  it("sem nada fora do padrão, zero", () => {
    expect(filtrosLigados(padrao)).toBe(0);
  });

  it("mostrar o resumo não conta como filtro", () => {
    expect(filtrosLigados({ ...padrao, resumo: true })).toBe(0);
  });

  it("conta cada filtro do painel fora do padrão, uma vez cada", () => {
    expect(
      filtrosLigados({ ...padrao, situacoes: ["aberta", "vencida"], categorias: ["imposto", "pessoal"], fornecedor: "Unimed" }),
    ).toBe(3);
    expect(filtrosLigados({ ...padrao, de: "2026-11-01", ate: "2026-11-15", tipoDeData: "entrada" })).toBe(2);
  });

  it("a aba e o mês do controle comum não são filtros do painel", () => {
    expect(filtrosLigados({ ...padrao, aba: "todas" })).toBe(0);
    expect(filtrosLigados({ ...padrao, mes: "2026-08", comparar: "2026-07", de: "2026-08-01", ate: "2026-08-31" })).toBe(0);
  });
});

describe("comFiltros e alternar (issue 11, D-7)", () => {
  const hoje = "2026-11-27";
  const padrao = lerFiltros({}, hoje);

  it("alternar liga o que está desligado e desliga o que está ligado, sem mexer no resto", () => {
    expect(alternar(["imposto"], "taxa-de-cartao")).toEqual(["imposto", "taxa-de-cartao"]);
    expect(alternar(["imposto", "taxa-de-cartao"], "imposto")).toEqual(["taxa-de-cartao"]);
  });

  it("comFiltros monta o link da página com a mudança, a partir dos filtros atuais", () => {
    expect(comFiltros("/contas/pagar", padrao, { categorias: ["imposto"] }, hoje)).toBe("/contas/pagar?categoria=imposto");
    expect(comFiltros("/contas/receber", { ...padrao, aba: "sabin" }, {}, hoje)).toBe("/contas/receber?aba=sabin");
    expect(comFiltros("/contas/pagar", { ...padrao, categorias: ["imposto"] }, { categorias: [] }, hoje)).toBe("/contas/pagar");
  });
});

describe("comPeriodo: atalho ou datas do painel dentro de um mês (issue 12)", () => {
  it("o mês passa a ser o do fim do período, e a comparação padrão acompanha", () => {
    expect(comPeriodo(padrao, { de: "2026-10-01", ate: "2026-10-31" })).toEqual({
      mes: "2026-10",
      comparar: "2026-09",
      de: "2026-10-01",
      ate: "2026-10-31",
    });
  });

  it("um período que atravessa meses é cortado no início do mês do fim", () => {
    expect(comPeriodo(padrao, { de: "2026-10-26", ate: "2026-11-01" })).toMatchObject({ mes: "2026-11", de: "2026-11-01", ate: "2026-11-01" });
  });

  it("uma comparação escolhida fica, menos quando vira o próprio mês", () => {
    expect(comPeriodo({ ...padrao, comparar: "2026-03" }, { de: "2026-10-01", ate: "2026-10-31" }).comparar).toBe("2026-03");
    expect(comPeriodo({ ...padrao, comparar: "2026-03" }, { de: "2026-03-01", ate: "2026-03-31" }).comparar).toBe("2026-02");
  });
});
