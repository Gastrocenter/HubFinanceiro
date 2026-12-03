import { describe, expect, it } from "vitest";
import { lerOrdemDosConvenios, margemCentavos, ordenarConvenios, planilhaDeConvenios, rotuloDaUnidade, taxaDeGlosa, type LinhaDoConvenio } from "./convenios";

const conv = (l: Partial<LinhaDoConvenio>): LinhaDoConvenio => ({
  convenio_id: 1, nome: "A", unidade: "stella", procedimentos: 1, bruto: "0", glosa: "0", recuperado: "0", liquido: "0",
  a_receber: "0", contas_a_receber: 0, ...l,
});

describe("convênios", () => {
  it("taxa de glosa sobre o produzido; sem produção, nula", () => {
    expect(taxaDeGlosa("10", "200")?.texto).toBe("5,0%");
    expect(taxaDeGlosa("0", "0")).toBeNull();
  });

  it("margem: bruto menos glosa arredondado uma vez, menos o repasse", () => {
    expect(margemCentavos("100.005", "0.001", 5000n)).toBe(5000n); // 100,004 → 10000 centavos
    expect(margemCentavos("10", "20", 0n)).toBe(-1000n);
  });

  it("ordena pela taxa sem ponto flutuante, com quem não produziu por último", () => {
    const linhas = [
      conv({ nome: "Alta", bruto: "100", glosa: "30" }),
      conv({ nome: "Baixa", bruto: "1000", glosa: "1" }),
      conv({ nome: "Só a receber", bruto: "0", a_receber: "50" }),
    ];
    expect(ordenarConvenios(linhas, "taxa", "desc").map((l) => l.nome)).toEqual(["Alta", "Baixa", "Só a receber"]);
    expect(ordenarConvenios(linhas, "a_receber", "desc")[0].nome).toBe("Só a receber");
    expect(ordenarConvenios(linhas, "nome", "asc").map((l) => l.nome)).toEqual(["Alta", "Baixa", "Só a receber"]);
  });

  it("lê a ordem do endereço", () => {
    expect(lerOrdemDosConvenios({})).toEqual({ coluna: "bruto", direcao: "desc" });
    expect(lerOrdemDosConvenios({ ordem: "taxa", dir: "asc" })).toEqual({ coluna: "taxa", direcao: "asc" });
  });

  it("planilha sem paciente, com a unidade por extenso", () => {
    const p = planilhaDeConvenios([conv({ nome: "Unimed", unidade: null, bruto: "1234.5", glosa: "12.345" })]);
    expect(p.colunas.some((c) => /paciente/i.test(c))).toBe(false);
    expect(p.linhas[0].slice(0, 6)).toEqual(["Unimed", "Sem unidade", "1", "1234,50", "12,35", "1,0%"]);
    expect(rotuloDaUnidade("sabin")).toBe("Albert Sabin");
  });
});
