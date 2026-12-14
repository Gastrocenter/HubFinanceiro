import { describe, expect, it } from "vitest";
import { montarTitulos, type LinhaDoTitulo } from "./montar-titulos";

const linha = (sobrescrever: Partial<LinhaDoTitulo>): LinhaDoTitulo => ({
  numeroRepasse: "8908", nomeProfissional: "Dra. Ana Teste", profissionalId: 7, dataRepasse: "2026-10-20", valorRepassado: "10",
  ...sobrescrever,
});

describe("montarTitulos", () => {
  it("um título por (profissional, lote), com o total exato e arredondado uma vez só (D-T)", () => {
    const titulos = montarTitulos([
      // Linha a linha: 88,24 + 88,24 = 176,48. No total: 176,488 → 176,49.
      linha({ valorRepassado: "88.244" }),
      linha({ valorRepassado: "88.244" }),
      linha({ nomeProfissional: "Dr. Bruno Teste", profissionalId: null, valorRepassado: "-0.0012" }),
      linha({ numeroRepasse: "9000", dataRepasse: "2026-10-29", valorRepassado: "0.1" }),
      linha({ numeroRepasse: "9000", dataRepasse: "2026-10-29", valorRepassado: "0.2" }),
    ]);
    expect(titulos).toEqual([
      { numeroRepasse: "8908", nomeProfissional: "Dra. Ana Teste", profissionalId: 7, dataRepasse: "2026-10-20", linhas: 2, totalExato: "176.488", totalCentavos: 17649n },
      { numeroRepasse: "8908", nomeProfissional: "Dr. Bruno Teste", profissionalId: null, dataRepasse: "2026-10-20", linhas: 1, totalExato: "-0.0012", totalCentavos: 0n },
      { numeroRepasse: "9000", nomeProfissional: "Dra. Ana Teste", profissionalId: 7, dataRepasse: "2026-10-29", linhas: 2, totalExato: "0.3", totalCentavos: 30n },
    ]);
  });

  it("na Unimed o título é o desconto: o valor repassado vem negativo (issue 44)", () => {
    const [t] = montarTitulos([linha({ valorRepassado: "-13.32" }), linha({ valorRepassado: "-20.43" })]);
    expect(t.totalCentavos).toBe(-3375n);
  });

  it("recusa lote com mais de uma data e linha sem valor ao profissional", () => {
    expect(() => montarTitulos([linha({}), linha({ dataRepasse: "2026-10-21" })])).toThrow(/data/);
    expect(() => montarTitulos([linha({ valorRepassado: null })])).toThrow(/valorRepassado/);
  });
});
