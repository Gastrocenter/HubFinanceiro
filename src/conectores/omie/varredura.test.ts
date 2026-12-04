import { describe, expect, it } from "vitest";
import { planejarVarredura } from "./varredura";

const apps = [{ codigo: "stella", dataDeCorte: "2027-01-01" }];

describe("planejarVarredura", () => {
  it("primeira vez: tudo completo, e movimentos desde o corte", () => {
    const jobs = planejarVarredura({ apps, dia: "2027-01-10", ultimaLeitura: new Map() });
    expect(jobs.map((j) => j.tipo)).toEqual(["categoria", "departamento", "conta_corrente", "cliente", "conta_pagar", "conta_receber", "movimento"]);
    expect(jobs.filter((j) => j.tipo !== "movimento").every((j) => j.completa && Object.keys(j.filtro).length === 0)).toBe(true);
    expect(jobs.at(-1)).toMatchObject({ completa: false, filtro: { dDtAltDe: "01/01/2027", dDtAltAte: "10/01/2027" } });
    expect(jobs[0].chave_idempotencia).toBe("varredura:stella:categoria:2027-01-10");
  });

  it("depois: só o que mudou desde a véspera da última leitura; cadastros pequenos seguem completos", () => {
    const ultimaLeitura = new Map([
      ["stella:conta_pagar", "2027-01-09"],
      ["stella:categoria", "2027-01-09"],
    ]);
    const jobs = planejarVarredura({ apps, dia: "2027-01-10", ultimaLeitura });
    expect(jobs.find((j) => j.tipo === "conta_pagar")).toMatchObject({
      completa: false,
      filtro: { filtrar_por_data_de: "08/01/2027", filtrar_por_data_ate: "10/01/2027", filtrar_apenas_alteracao: "S" },
    });
    expect(jobs.find((j) => j.tipo === "categoria")).toMatchObject({ completa: true, filtro: {} });
  });

  it("dia 1º relê tudo, para achar o que foi excluído sem aviso", () => {
    const jobs = planejarVarredura({ apps, dia: "2027-02-01", ultimaLeitura: new Map([["stella:conta_receber", "2027-01-31"]]) });
    expect(jobs.find((j) => j.tipo === "conta_receber")).toMatchObject({ completa: true, filtro: {} });
  });

  it("sem data de corte, movimentos dos últimos 90 dias", () => {
    const jobs = planejarVarredura({ apps: [{ codigo: "sabin", dataDeCorte: null }], dia: "2027-01-10", ultimaLeitura: new Map() });
    expect(jobs.at(-1)?.filtro).toEqual({ dDtAltDe: "12/10/2026", dDtAltAte: "10/01/2027" });
  });
});
