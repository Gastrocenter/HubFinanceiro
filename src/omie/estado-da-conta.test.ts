import { describe, expect, it } from "vitest";
import {
  estadoDaContaNoOmie,
  lerFiltroDoOmie,
  passaNoFiltro,
  podeAprovar,
  podeIrAoOmie,
  rotuloDoEstado,
  type AprovacaoDaConta,
} from "./estado-da-conta";

const aprovacao = (situacao: AprovacaoDaConta["situacao"], extra: Partial<AprovacaoDaConta> = {}): AprovacaoDaConta => ({
  chave: "PD-GASTRO-1-10",
  valor: "150.00",
  situacao,
  motivo: null,
  decisao: null,
  ...extra,
});

describe("estadoDaContaNoOmie", () => {
  it("conta que não passa por aprovação (a receber, taxa, já paga) fica pronta", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "stella" });
    expect(e).toEqual({ estado: "aprovada", app: "stella" });
    expect(rotuloDoEstado(e)).toBe("Pronta");
    expect(podeIrAoOmie(e)).toBe(true);
    expect(podeAprovar(e)).toBe(false);
  });

  it("conta a pagar em aberto espera aprovação e não vai ao Omie (21/12/2026)", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "stella" }, undefined, false, aprovacao("esperando"));
    expect(e).toEqual({ estado: "esperando", chave: "PD-GASTRO-1-10", valor: "150.00", falta: null });
    expect(rotuloDoEstado(e)).toBe("Esperando aprovação");
    expect(podeIrAoOmie(e)).toBe(false);
    expect(podeAprovar(e)).toBe(true);
  });

  it("esperando aprovação vem antes do que falta, e mostra o que falta", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["categoria"] }, undefined, false, aprovacao("esperando"));
    expect(e).toMatchObject({ estado: "esperando", falta: "Falta categoria do Omie" });
  });

  it("um envio com erro que perdeu a aprovação (a conta mudou) volta a esperar", () => {
    const envio = { chave: "PD-GASTRO-1-10", estado: "pendente" as const, erro: "x" };
    expect(estadoDaContaNoOmie({ estado: "pronta", app: "stella" }, envio, false, aprovacao("esperando")).estado).toBe("esperando");
  });

  it("devolvida leva o motivo e pode ser aprovada de novo", () => {
    const e = estadoDaContaNoOmie(
      { estado: "pronta", app: "stella" },
      undefined,
      false,
      aprovacao("devolvida", { motivo: "Conferir a nota", decisao: "Devolvida por Raíssa em 21/12/2026 10:00" }),
    );
    expect(e).toEqual({
      estado: "devolvida",
      chave: "PD-GASTRO-1-10",
      valor: "150.00",
      motivo: "Conferir a nota",
      decisao: "Devolvida por Raíssa em 21/12/2026 10:00",
    });
    expect(rotuloDoEstado(e)).toBe("Devolvida");
    expect(podeIrAoOmie(e)).toBe(false);
    expect(podeAprovar(e)).toBe(true);
  });

  it("aprovada por alguém pode ir ao Omie e diz quem aprovou", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "sabin" }, undefined, false, aprovacao("aprovada", { decisao: "Aprovada por Raíssa" }));
    expect(e).toEqual({ estado: "aprovada", app: "sabin", decisao: "Aprovada por Raíssa" });
    expect(rotuloDoEstado(e)).toBe("Aprovada");
    expect(podeIrAoOmie(e)).toBe(true);
    expect(podeAprovar(e)).toBe(false);
  });

  it("aprovada mas faltando algo fica bloqueada", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["unidade"] }, undefined, false, aprovacao("aprovada"));
    expect(e.estado).toBe("bloqueada");
  });

  it("já no Omie, a aprovação não muda o estado", () => {
    const envio = { chave: "PD-9", estado: "enviado" as const, erro: null };
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, envio, false, aprovacao("esperando")).estado).toBe("enviada");
  });

  it("bloqueada leva o que falta na linha", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["categoria", "cliente"] });
    expect(e).toEqual({ estado: "bloqueada", motivo: "Falta categoria do Omie e fornecedor ou cliente" });
    expect(podeIrAoOmie(e)).toBe(false);
  });

  it("o último envio com erro mostra a mensagem e pode ir de novo", () => {
    const e = estadoDaContaNoOmie({ estado: "pronta", app: "sabin" }, { chave: "PD-1", estado: "pendente", erro: "Cliente não encontrado" });
    expect(e).toEqual({ estado: "erro", app: "sabin", erro: "Cliente não encontrado" });
    expect(podeIrAoOmie(e)).toBe(true);
  });

  it("enquanto falta algo, o erro antigo não importa: a conta está bloqueada", () => {
    const e = estadoDaContaNoOmie({ estado: "falta", faltas: ["unidade"] }, { chave: "PD-1", estado: "pendente", erro: "x" });
    expect(e.estado).toBe("bloqueada");
  });

  it("enviada traz a chave do título", () => {
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, { chave: "PD-9", estado: "enviado", erro: null })).toEqual({
      estado: "enviada",
      chave: "PD-9",
      pagoEm: null,
    });
    expect(rotuloDoEstado({ estado: "enviada", chave: null, pagoEm: null })).toBe("No Omie");
  });

  it("enviada e paga no Omie traz a data da baixa (issue 28)", () => {
    const envio = { chave: "PD-9", estado: "enviado" as const, erro: null, pagoEm: "2027-01-25" };
    const e = estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, envio);
    expect(e).toEqual({ estado: "enviada", chave: "PD-9", pagoEm: "2027-01-25" });
    expect(rotuloDoEstado(e)).toBe("Pago no Omie");
  });

  it("enviada com a pendência aberta mudou no ProDoctor", () => {
    const envio = { chave: "PD-9", estado: "enviado" as const, erro: null };
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, envio, true)).toEqual({ estado: "mudou", app: "stella", chave: "PD-9" });
    expect(rotuloDoEstado({ estado: "mudou", app: "stella", chave: "PD-9" })).toBe("Mudou no ProDoctor");
    // Sem o envio não há chave para cancelar: fica como enviada.
    expect(estadoDaContaNoOmie({ estado: "enviada", app: "stella" }, undefined, true).estado).toBe("enviada");
  });

  it("título cancelado volta a ser só a prontidão", () => {
    expect(estadoDaContaNoOmie({ estado: "pronta", app: "stella" }, { chave: "PD-2", estado: "cancelado", erro: null }).estado).toBe(
      "aprovada",
    );
  });

  it("fora e desconhecida não vão ao Omie", () => {
    expect(podeIrAoOmie(estadoDaContaNoOmie({ estado: "fora" }))).toBe(false);
    expect(rotuloDoEstado(estadoDaContaNoOmie({ estado: "desconhecida" }))).toBe("—");
  });
});

describe("filtro do Omie", () => {
  it("lê só os quatro valores do endereço", () => {
    expect(lerFiltroDoOmie("aprovada")).toBe("aprovada");
    expect(lerFiltroDoOmie("esperando")).toBe("esperando");
    expect(lerFiltroDoOmie("devolvida")).toBe("devolvida");
    expect(lerFiltroDoOmie("prontas")).toBeNull();
    expect(lerFiltroDoOmie(undefined)).toBeNull();
  });

  it("excluída no Omie: a que não pede aprovação volta com o envio; a pagar volta para aprovação e, aprovada, segue", () => {
    const envio = { chave: "k", estado: "pendente", erro: null, excluidaEm: "2026-12-30T12:00:00Z" } as const;
    const pronta = { estado: "pronta", app: "stella" } as const;
    const excluida = estadoDaContaNoOmie(pronta, envio);
    expect(excluida).toEqual({ estado: "excluida", app: "stella" });
    expect(rotuloDoEstado(excluida)).toBe("Excluída no Omie");
    expect(podeIrAoOmie(excluida)).toBe(true);
    expect(passaNoFiltro(excluida, "aprovada")).toBe(true);
    expect(estadoDaContaNoOmie(pronta, envio, false, aprovacao("devolvida", { motivo: "Excluída no Omie" })).estado).toBe("devolvida");
    expect(estadoDaContaNoOmie(pronta, envio, false, aprovacao("aprovada")).estado).toBe("aprovada");
    expect(estadoDaContaNoOmie(pronta, { ...envio, erro: "x" }).estado).toBe("erro");
  });

  it("sem filtro passa tudo; com filtro, só o estado", () => {
    const aprovada = estadoDaContaNoOmie({ estado: "pronta", app: "stella" });
    expect(passaNoFiltro(aprovada, null)).toBe(true);
    expect(passaNoFiltro(aprovada, "aprovada")).toBe(true);
    expect(passaNoFiltro(aprovada, "bloqueada")).toBe(false);
  });
});
