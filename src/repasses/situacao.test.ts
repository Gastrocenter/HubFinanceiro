import { describe, expect, it } from "vitest";
import { comSituacao, planilhaDoDemonstrativo, planilhaDosRepasses, situacaoDoProfissional, totaisPorSituacao, type TituloDeRepasse } from "./situacao";

const titulo = (t: Partial<TituloDeRepasse>): TituloDeRepasse => ({
  numero_repasse: "8000", data_repasse: "2026-11-10", profissional_id: 1, nome: "Dra. A", linhas: 1, total_centavos: "100", ...t,
});

describe("situação dos títulos", () => {
  const titulos = [
    titulo({ numero_repasse: "8000", total_centavos: "1000" }),
    titulo({ numero_repasse: "8000", profissional_id: 2, total_centavos: "250" }),
    titulo({ numero_repasse: "8001", total_centavos: "300" }),
    titulo({ numero_repasse: "8002", total_centavos: "45" }),
    titulo({ numero_repasse: null, total_centavos: "5" }),
  ];
  const lotes = [
    { num_repasse: "8000", contas: 2, pagas: 2, ultima_efetivacao: "2026-11-15" },
    { num_repasse: "8001", contas: 2, pagas: 1, ultima_efetivacao: "2026-11-16" },
  ];

  it("lote todo pago → pago com a data; alguma em aberto → a pagar; sem conta → sem conta", () => {
    const s = comSituacao(titulos, lotes);
    expect(s.map((t) => t.situacao)).toEqual(["pago", "pago", "a_pagar", "sem_conta", "sem_conta"]);
    expect(s[0].pagoEm).toBe("2026-11-15");
    expect(s[2].pagoEm).toBeNull();
  });

  it("pago + a pagar + sem conta = devido", () => {
    const t = totaisPorSituacao(comSituacao(titulos, lotes));
    expect(t).toEqual({ devido: 1600n, pago: 1250n, a_pagar: 300n, sem_conta: 50n });
    expect(t.pago + t.a_pagar + t.sem_conta).toBe(t.devido);
  });

  it("sem nenhuma conta ligada (o caso de hoje), tudo é sem conta", () => {
    const t = totaisPorSituacao(comSituacao(titulos, []));
    expect(t.sem_conta).toBe(t.devido);
  });

  it("profissional com títulos em situações diferentes fica parcial", () => {
    const s = comSituacao(titulos, lotes);
    expect(situacaoDoProfissional(s.filter((t) => t.profissional_id === 1))).toBe("parcial");
    expect(situacaoDoProfissional(s.filter((t) => t.profissional_id === 2))).toBe("pago");
    expect(situacaoDoProfissional([])).toBeNull();
  });
});

describe("planilhas do repasse", () => {
  it("o demonstrativo fecha cada lote arredondado uma vez e o total é a soma dos títulos", () => {
    const l = (lote: string, valor: string) => ({
      numero_repasse: lote, data_repasse: "2026-11-10", data: "2026-11-01", procedimento: "Consulta", convenio: "Unimed",
      funcao: "Médico", base_bruta: "100", imposto: "0", valor_repassado: valor,
    });
    const p = planilhaDoDemonstrativo([l("1", "0.005"), l("1", "0.005"), l("2", "10.004")]);
    expect(p.linhas.map((x) => [x[0], x[8]])).toEqual([
      ["1", "0,01"], ["1", "0,01"], ["Total do lote 1", "0,01"],
      ["2", "10,00"], ["Total do lote 2", "10,00"],
      ["Total", "10,01"],
    ]);
    expect(p.colunas.some((c) => /paciente/i.test(c))).toBe(false);
  });

  it("a tabela leva a situação por extenso", () => {
    const p = planilhaDosRepasses([{ nome: "Dra. A", titulos: 2, linhas: 5, total_centavos: "12345", situacao: "sem_conta" }]);
    expect(p.linhas).toEqual([["Dra. A", "2", "5", "123,45", "Sem conta"]]);
  });
});
