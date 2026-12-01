import { describe, expect, it } from "vitest";
import { despesasDoMes, montarCascata, type CategoriaRealizada } from "./cascata";
import { somarValores } from "@/dominio/valor";

const cat = (c: Partial<CategoriaRealizada> & Pick<CategoriaRealizada, "natureza" | "categoria" | "total">): CategoriaRealizada => ({
  categoriaSlug: c.categoria.toLowerCase().replace(/\s+/g, "-"),
  abaixoDaLinha: false,
  contas: 1,
  ...c,
});

const outubro: CategoriaRealizada[] = [
  cat({ natureza: "receber", categoria: "Colonoscopia", total: "234665.23" }),
  cat({ natureza: "receber", categoria: "Pessoal", total: "52468.14" }),
  cat({ natureza: "pagar", categoria: "Pessoal", total: "206358.81" }),
  cat({ natureza: "pagar", categoria: "Sem categoria", categoriaSlug: "sem-categoria", total: "1200" }),
  cat({ natureza: "pagar", categoria: "Imposto", total: "103748.40" }),
  cat({ natureza: "pagar", categoria: "Marketing", total: "4702.70" }),
  cat({ natureza: "pagar", categoria: "Despesa bancária", total: "573.18" }),
  cat({ natureza: "pagar", categoria: "Investimento", total: "1671.25", abaixoDaLinha: true }),
  cat({ natureza: "pagar", categoria: "Retirada", total: "1000", abaixoDaLinha: true }),
  cat({ natureza: "receber", categoria: "Retirada", total: "100", abaixoDaLinha: true }),
];

describe("montarCascata (issue 18)", () => {
  const c = montarCascata(outubro, { corte: "5000" });

  it("começa nas entradas (tudo o que foi recebido no resultado operacional)", () => {
    expect(c.degraus[0]).toMatchObject({ tipo: "entrada", rotulo: "Entradas", valor: "287133.37", de: "0", ate: "287133.37" });
  });

  it("desce uma categoria de despesa por degrau, da maior para a menor, e Sem categoria tem degrau próprio", () => {
    const saidas = c.degraus.filter((d) => d.tipo === "saida" && !d.abaixoDaLinha).map((d) => d.rotulo);
    expect(saidas).toEqual(["Pessoal", "Imposto", "Sem categoria", "Outras"]);
  });

  it("agrupa em Outras as categorias abaixo do corte, mas nunca esconde Sem categoria", () => {
    const outras = c.degraus.find((d) => d.rotulo === "Outras");
    expect(outras).toMatchObject({ valor: "5275.88", categorias: ["marketing", "despesa-bancária"] });
    expect(c.degraus.find((d) => d.rotulo === "Sem categoria")).toMatchObject({ valor: "1200", categorias: ["sem-categoria"] });
  });

  it("o resultado operacional é entradas − despesas operacionais, igual ao realizado (recebido − pago)", () => {
    const operacional = c.degraus.find((d) => d.tipo === "subtotal" && d.rotulo === "Resultado operacional");
    // recebido 287133.37 − pago (206358.81 + 1200 + 103748.40 + 4702.70 + 573.18 = 316583.09)
    expect(operacional).toMatchObject({ valor: "-29449.72", de: "0", ate: "-29449.72" });
    expect(c.operacional).toBe("-29449.72");
  });

  it("depois do operacional, Investimento e Retirada (líquidos) até a sobra de caixa", () => {
    const fim = c.degraus.slice(c.degraus.findIndex((d) => d.rotulo === "Resultado operacional") + 1);
    expect(fim.map((d) => [d.rotulo, d.valor])).toEqual([
      ["Investimento", "1671.25"],
      ["Retirada", "900"],
      ["Sobra de caixa", "-32020.97"],
    ]);
  });

  it("o último degrau é entradas − todas as saídas consideradas", () => {
    const saidas = c.degraus.filter((d) => d.tipo === "saida").map((d) => d.valor);
    expect(c.sobra).toBe(somarValores([c.degraus[0].valor, ...saidas.map((v) => `-${v}`)]));
    expect(c.degraus.at(-1)).toMatchObject({ tipo: "subtotal", rotulo: "Sobra de caixa", ate: c.sobra });
  });

  it("cada saída começa onde a anterior parou", () => {
    for (let i = 1; i < c.degraus.length; i++) {
      const d = c.degraus[i];
      if (d.tipo === "saida") expect(d.de).toBe(c.degraus[i - 1].ate);
    }
  });

  it("mês sem contas: entradas, operacional e sobra em zero, sem degraus de saída", () => {
    const vazio = montarCascata([], { corte: "5000" });
    expect(vazio.degraus.map((d) => d.rotulo)).toEqual(["Entradas", "Resultado operacional", "Sobra de caixa"]);
    expect(vazio.sobra).toBe("0");
  });

  it("Outras só aparece se juntar alguma categoria", () => {
    const sem = montarCascata([cat({ natureza: "pagar", categoria: "Pessoal", total: "9000" })], { corte: "5000" });
    expect(sem.degraus.some((d) => d.rotulo === "Outras")).toBe(false);
  });
});

describe("despesasDoMes: as barras de Para onde vai o dinheiro (issue 17)", () => {
  it("só despesa paga operacional, da maior para a menor, com Sem categoria como uma barra qualquer", () => {
    expect(despesasDoMes(outubro).map((c) => [c.categoria, c.total])).toEqual([
      ["Pessoal", "206358.81"],
      ["Imposto", "103748.40"],
      ["Marketing", "4702.70"],
      ["Sem categoria", "1200"],
      ["Despesa bancária", "573.18"],
    ]);
  });
});
