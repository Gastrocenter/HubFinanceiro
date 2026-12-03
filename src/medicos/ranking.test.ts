import { describe, expect, it } from "vitest";
import { lerOrdem, lerPeriodo, mediaPorDia, mesesDoPeriodo, montarRanking, ordenarRanking, ticketMedio, type LinhaDeProducao } from "./ranking";

const prod = (l: Partial<LinhaDeProducao>): LinhaDeProducao => ({
  agrupamento: "profissional", profissional_id: 1, nome: "A", eh_medico: true, especialidade: "Gastro",
  procedimentos: 1, dias: 1, bruto: "0", glosa: "0", recuperado: "0", liquido: "0", ...l,
});

describe("período", () => {
  it("lê o período e lista os meses até o escolhido, atravessando o ano", () => {
    expect(lerPeriodo({ periodo: "3m" })).toBe("3m");
    expect(lerPeriodo({ periodo: "x" })).toBe("mes");
    expect(mesesDoPeriodo("2027-01", "3m")).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(mesesDoPeriodo("2026-12", "mes")).toEqual(["2026-12"]);
    expect(mesesDoPeriodo("2026-12", "12m")).toHaveLength(12);
  });
});

describe("montarRanking", () => {
  const producao = [
    prod({ agrupamento: "total", profissional_id: null, nome: "Total", eh_medico: null, procedimentos: 6, dias: 3, bruto: "700.3" }),
    prod({ profissional_id: 1, nome: "Dra. A", procedimentos: 3, bruto: "300.10", glosa: "10" }),
    prod({ profissional_id: 2, nome: "Dr. B", procedimentos: 1, bruto: "400" }),
    prod({ profissional_id: 3, nome: "Técnica", eh_medico: false, procedimentos: 1, bruto: "0.1" }),
    prod({ profissional_id: null, nome: "Sem de-para X", eh_medico: null, procedimentos: 1, bruto: "0.1" }),
  ];
  const repasses = [
    { profissional_id: 1, nome: "Dra. A", total_centavos: "5000" },
    { profissional_id: 1, nome: "Dra. A", total_centavos: "1" }, // outro mês do período
    { profissional_id: 9, nome: "Dr. Só repasse", total_centavos: "700" },
  ];

  it("separa médicos, outros e não revisados, e o total soma tudo", () => {
    const r = montarRanking(producao, repasses, new Map([[9, true]]));
    expect(r.medicos.map((m) => m.nome)).toEqual(["Dr. B", "Dra. A", "Dr. Só repasse"]);
    expect(r.outros).toMatchObject({ profissionais: 1, bruto: "0.1" });
    expect(r.naoRevisados).toMatchObject({ profissionais: 1, bruto: "0.1" });
    expect(r.total).toMatchObject({ procedimentos: 6, bruto: "700.3", repasseCentavos: 5701n });
    expect(r.dias).toBe(3);
  });

  it("soma o repasse de todos os meses de cada profissional e calcula o ticket", () => {
    const a = montarRanking(producao, repasses).medicos.find((m) => m.nome === "Dra. A")!;
    expect(a.repasseCentavos).toBe(5001n);
    expect(a.ticketCentavos).toBe(10003n); // 30010 ÷ 3 = 10003,33…
  });

  it("sem permissão de repasse, o repasse fica nulo e ninguém entra só pelo repasse", () => {
    const r = montarRanking(producao, null);
    expect(r.medicos.every((m) => m.repasseCentavos === null)).toBe(true);
    expect(r.total.repasseCentavos).toBeNull();
    expect(r.medicos).toHaveLength(2);
  });
});

describe("ordenação", () => {
  it("ordena por coluna nos dois sentidos, exato no dinheiro", () => {
    const { medicos } = montarRanking(
      [prod({ profissional_id: 1, nome: "A", bruto: "10.05", procedimentos: 5 }), prod({ profissional_id: 2, nome: "B", bruto: "10.5", procedimentos: 1 })],
      null,
    );
    expect(ordenarRanking(medicos, "bruto", "desc").map((m) => m.nome)).toEqual(["B", "A"]);
    expect(ordenarRanking(medicos, "procedimentos", "desc").map((m) => m.nome)).toEqual(["A", "B"]);
    expect(ordenarRanking(medicos, "nome", "asc").map((m) => m.nome)).toEqual(["A", "B"]);
  });
  it("lê a ordem do endereço, com padrão produzido decrescente", () => {
    expect(lerOrdem({})).toEqual({ coluna: "bruto", direcao: "desc" });
    expect(lerOrdem({ ordem: "ticket", dir: "asc" })).toEqual({ coluna: "ticket", direcao: "asc" });
    expect(lerOrdem({ ordem: "paciente" })).toEqual({ coluna: "bruto", direcao: "desc" });
  });
});

describe("médias", () => {
  it("ticket médio meio para cima e média por dia com uma casa", () => {
    expect(ticketMedio("0.05", 2)).toBe(3n);
    expect(ticketMedio("100", 0)).toBe(0n);
    expect(mediaPorDia(25, 2)).toBe("12,5");
    expect(mediaPorDia(10, 3)).toBe("3,3");
    expect(mediaPorDia(5, 0)).toBe("—");
  });
});
