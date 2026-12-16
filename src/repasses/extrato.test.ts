import { describe, expect, it } from "vitest";
import { explicarLinha, montarExtrato, observacaoDaLinha, planilhaDoDemonstrativo, type LinhaDoDemonstrativo } from "./extrato";

// Valores de linhas reais de out/2026, sem paciente.
const linha = (l: Partial<LinhaDoDemonstrativo>): LinhaDoDemonstrativo => ({
  numero_repasse: "1", data_repasse: "2026-10-20", data: "2026-10-01", procedimento: "Consulta", convenio: "Bradesco Saúde",
  funcao: "", base_bruta: "134.79", imposto: "24.2622", valor_repassado: "110.53", parte_medico: "110.53",
  parte_clinica: "-0.0022", glosa: "0", recuperado: "0", ...l,
});

const unimed = linha({
  convenio: "Unimed Juiz de Fora - Procedimentos com Pacote", procedimento: "Polipectomia", base_bruta: "1098.48", imposto: "0",
  parte_medico: "1046.37", parte_clinica: "52.11", valor_repassado: "-52.11",
});

describe("cada linha do extrato se explica", () => {
  it("convênio comum: valor − imposto = parte do médico, a taxa é só resto de arredondamento", () => {
    const l = explicarLinha(linha({}), "2026-10");
    expect(l.recebidoDireto).toBe(false);
    expect(l.taxa).toBe("-0.0022");
  });

  it("Unimed: o médico recebeu direto e o acerto devolve a parte da clínica", () => {
    const l = explicarLinha(unimed, "2026-10");
    expect(l.recebidoDireto).toBe(true);
    expect(l.taxa).toBe("0");
    expect(observacaoDaLinha(l)).toBe("Recebido direto do convênio; devolve a parte da clínica");
  });

  it("a diferença que o ProDoctor não explica vira taxa administrativa, com sinal", () => {
    expect(explicarLinha(linha({ base_bruta: "242.1665", imposto: "43.59", parte_medico: "174.37", valor_repassado: "174.37" }), "2026-10").taxa)
      .toBe("24.2065");
    expect(explicarLinha(linha({ base_bruta: "63", imposto: "11.34", parte_medico: "57.86", valor_repassado: "57.86" }), "2026-10").taxa)
      .toBe("-6.2");
  });

  it("marca atendimento de mês anterior e glosa", () => {
    const l = explicarLinha(linha({ data: "2025-08-15", glosa: "10", recuperado: "4.5" }), "2026-10");
    expect(l.atendimentoDe).toBe("2025-08");
    expect(observacaoDaLinha(l)).toBe("Atendimento de ago/2025 · Glosado 10,00, recuperado 4,50");
    expect(explicarLinha(linha({ data: "2026-10-31" }), "2026-10").atendimentoDe).toBeNull();
    expect(explicarLinha(linha({ data: null }), "2026-10").atendimentoDe).toBeNull();
  });
});

describe("extrato do profissional no mês", () => {
  const linhas = [
    linha({ numero_repasse: "1", valor_repassado: "50.004", parte_medico: "50.004" }),
    linha({ numero_repasse: "1", valor_repassado: "50.004", parte_medico: "50.004", data: "2026-08-02" }),
    { ...unimed, numero_repasse: "2", glosa: "5" },
  ];

  it("o total é a soma dos lotes, cada um arredondado uma vez, com o desconto abatido", () => {
    const e = montarExtrato(linhas, "2026-10");
    expect(e.lotes).toEqual([
      { lote: "1", dataRepasse: "2026-10-20", total: 10001n },
      { lote: "2", dataRepasse: "2026-10-20", total: -5211n },
    ]);
    expect(e.total).toBe(4790n);
    expect(e.antigos).toBe(1);
    expect(e.glosados).toBe(1);
  });

  it("agrupa por convênio, maior acerto primeiro, e só conta como devolvido a parte da clínica de quem recebeu direto", () => {
    const e = montarExtrato(linhas, "2026-10");
    expect(e.convenios.map((g) => [g.convenio, g.linhas.length, g.noAcerto, g.devolvido])).toEqual([
      ["Bradesco Saúde", 2, 10001n, 0n],
      ["Unimed Juiz de Fora - Procedimentos com Pacote", 1, -5211n, 5211n],
    ]);
    expect(e.convenios[1]).toMatchObject({ valor: 109848n, imposto: 0n, taxa: 0n, parteMedico: 104637n, parteClinica: 5211n });
  });

  it("sem procedimento, fica vazio", () => {
    expect(montarExtrato([], "2026-10")).toEqual({ convenios: [], lotes: [], total: 0n, antigos: 0, glosados: 0 });
  });
});

describe("planilha do extrato", () => {
  const p = planilhaDoDemonstrativo([linha({}), unimed], "2026-10");

  it("a parte da clínica só aparece onde o médico a devolve", () => {
    const i = p.colunas.indexOf("Devolve à clínica");
    expect(p.linhas.map((l) => [l[0], l[i]])).toEqual([
      ["Bradesco Saúde", ""],
      ["Total Bradesco Saúde", ""],
      ["Unimed Juiz de Fora - Procedimentos com Pacote", "52,11"],
      ["Total Unimed Juiz de Fora - Procedimentos com Pacote", "52,11"],
      ["Líquido do mês (soma dos lotes)", ""],
    ]);
  });

  it("fecha no líquido do mês e não tem coluna de paciente", () => {
    expect(p.linhas.at(-1)?.[p.colunas.indexOf("No acerto")]).toBe("58,42");
    expect(p.linhas.every((l) => l.length === p.colunas.length)).toBe(true);
    expect(p.colunas.some((c) => /paciente|prontu/i.test(c))).toBe(false);
  });
});
