import { describe, expect, it } from "vitest";
import { diasDoPeriodo, lerAgenda, linkDaAgenda, montarDias, navegar, periodoDaAgenda, type ContaDaAgenda } from "./agenda";

const hoje = "2026-12-03"; // quinta

describe("lerAgenda", () => {
  it("padrão: a semana de hoje, com tudo", () => {
    expect(lerAgenda({}, hoje)).toEqual({ visao: "semana", dia: hoje, tipo: "tudo" });
  });
  it("lê o endereço e ignora valor inválido", () => {
    expect(lerAgenda({ visao: "mes", dia: "2027-02-10", tipo: "pagar" }, hoje)).toEqual({ visao: "mes", dia: "2027-02-10", tipo: "pagar" });
    expect(lerAgenda({ visao: "ano", dia: "2027-02-30", tipo: "x" }, hoje)).toEqual({ visao: "semana", dia: hoje, tipo: "tudo" });
  });
});

describe("periodoDaAgenda", () => {
  it("a semana vai de segunda a domingo", () => {
    expect(periodoDaAgenda("semana", hoje)).toEqual({ de: "2026-11-30", ate: "2026-12-06" });
    expect(periodoDaAgenda("semana", "2026-11-30")).toEqual({ de: "2026-11-30", ate: "2026-12-06" });
    expect(periodoDaAgenda("semana", "2026-12-06")).toEqual({ de: "2026-11-30", ate: "2026-12-06" });
  });

  it("a semana atravessa a virada do ano", () => {
    const p = periodoDaAgenda("semana", "2027-01-01");
    expect(p).toEqual({ de: "2026-12-28", ate: "2027-01-03" });
    expect(diasDoPeriodo(p)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });

  it("o calendário do mês começa na segunda antes do dia 1 e termina no domingo depois do último dia", () => {
    expect(periodoDaAgenda("mes", hoje)).toEqual({ de: "2026-11-30", ate: "2027-01-03" });
    // Fevereiro de 2027 começa numa segunda e termina num domingo: só as quatro semanas dele.
    expect(periodoDaAgenda("mes", "2027-02-14")).toEqual({ de: "2027-02-01", ate: "2027-02-28" });
    expect(diasDoPeriodo(periodoDaAgenda("mes", hoje)).length % 7).toBe(0);
  });
});

describe("navegar", () => {
  it("a semana anda sete dias, inclusive na virada do ano", () => {
    expect(navegar("semana", "2026-12-30", 1)).toBe("2027-01-06");
    expect(navegar("semana", "2027-01-02", -1)).toBe("2026-12-26");
  });
  it("o mês vai ao dia 1 do mês vizinho", () => {
    expect(navegar("mes", "2026-12-31", 1)).toBe("2027-01-01");
    expect(navegar("mes", "2026-03-31", -1)).toBe("2026-02-01");
  });
});

describe("linkDaAgenda", () => {
  it("só escreve o que difere do padrão", () => {
    const e = lerAgenda({}, hoje);
    expect(linkDaAgenda(e, {}, "stella", hoje)).toBe("/agenda");
    expect(linkDaAgenda(e, { visao: "mes", dia: "2027-01-01", tipo: "receber" }, "todas", hoje)).toBe(
      "/agenda?visao=mes&dia=2027-01-01&tipo=receber&aba=todas",
    );
  });
});

describe("montarDias", () => {
  const conta = (c: Partial<ContaDaAgenda>): ContaDaAgenda => ({
    id: 1, natureza: "pagar", vencimento: "2026-12-31", fornecedor: "Cemig", item: "Energia", valor: "100", situacao: "aberta", ...c,
  });
  const contas = [
    conta({ id: 1, valor: "100.10" }),
    conta({ id: 2, natureza: "receber", valor: "250", situacao: "efetivada" }),
    conta({ id: 3, vencimento: "2027-01-01", valor: "40" }),
    conta({ id: 4, vencimento: "2026-12-29", valor: "7", situacao: "vencida" }),
  ];
  const semana = periodoDaAgenda("semana", "2026-12-31");

  it("põe cada conta no dia do vencimento, dos dois lados da virada do ano, sem perder nenhuma", () => {
    const dias = montarDias(contas, semana, "2026-12", hoje, "tudo");
    expect(dias.flatMap((d) => d.contas.map((c) => c.id)).sort()).toEqual([1, 2, 3, 4]);
    const d31 = dias.find((d) => d.data === "2026-12-31")!;
    expect(d31).toMatchObject({ aReceber: "250", aPagar: "100.1", saldo: "149.9", temAtraso: false, noMes: true });
    expect(d31.contas.map((c) => c.id)).toEqual([2, 1]);
    expect(dias.find((d) => d.data === "2027-01-01")).toMatchObject({ aPagar: "40", saldo: "-40", noMes: false });
  });

  it("marca atraso, fim de semana e hoje", () => {
    const dias = montarDias(contas, semana, "2026-12", "2026-12-29", "tudo");
    expect(dias.find((d) => d.data === "2026-12-29")).toMatchObject({ temAtraso: true, ehHoje: true, fimDeSemana: false });
    expect(dias.filter((d) => d.fimDeSemana).map((d) => d.data)).toEqual(["2027-01-02", "2027-01-03"]);
  });

  it("o tipo mostra só a pagar ou só a receber", () => {
    const dias = montarDias(contas, semana, "2026-12", hoje, "receber");
    expect(dias.flatMap((d) => d.contas.map((c) => c.id))).toEqual([2]);
    expect(dias.find((d) => d.data === "2026-12-31")).toMatchObject({ aPagar: "0", saldo: "250" });
  });
});
