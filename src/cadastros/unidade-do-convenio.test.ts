import { describe, expect, it } from "vitest";
import { lerUnidadePedida, unidadeDeConvenioNovo, unidadeDoConvenio } from "./unidade-do-convenio";

describe("unidadeDoConvenio (issue 13)", () => {
  it("sufixo da Sabin, em todas as grafias do ProDoctor → Albert Sabin", () => {
    for (const nome of [
      "Unimed Juiz de Fora - Unidade Sabin",
      "Unimed Juiz de Fora - Unidade Sabin - Pac. Internados",
      "Cassi - 0Unidade Sabin",
      "Saúde Servidor - .Unidade Sabin (Atendimento Suspenso Temporariamente)",
      "Particular - U Sabin PIX",
      "zParticular - U Sabin   Desconto",
      "Internado Unidade Albert Sabin - Outros Convênios",
      "Plasc - (Unidade Sabin)",
      "xPromed (Descredenciado) Unidade Sabin",
      "AmilxGolden - Sabin (NÃO MARCAR)",
      "UNIMED - UNIDADE SABIN",
    ]) {
      expect(unidadeDoConvenio(nome), nome).toBe("sabin");
    }
  });

  it("Sabin Sinai, em qualquer variação, fica em branco: ainda não se sabe a unidade", () => {
    for (const nome of [
      "Sabin Sinai",
      "Sabin Sinai - 0Unidade Sabin",
      "Sabin Sinai - Monik Assis",
      "Sabin Sinai - UROJF",
      "zSabin Sinai - Eduardo (finaliza em 20/10/24)",
      "SABIN  SINAI",
    ]) {
      expect(unidadeDoConvenio(nome), nome).toBeNull();
    }
  });

  it("sem marca da Sabin → Stella Central", () => {
    for (const nome of ["Unimed Juiz de Fora", "Particular - PIX", "Cassi", "Internado - Outros Convênios", "Sabinópolis Saúde", ""]) {
      expect(unidadeDoConvenio(nome), nome).toBe("stella");
    }
  });
});

describe("lerUnidadePedida", () => {
  it("aceita Stella, Sabin e vazio (sem unidade); o resto é inválido", () => {
    expect(lerUnidadePedida("stella")).toBe("stella");
    expect(lerUnidadePedida("sabin")).toBe("sabin");
    expect(lerUnidadePedida("")).toBeNull();
    for (const v of ["todas", "tni", null]) expect(lerUnidadePedida(v)).toBeUndefined();
  });
});

describe("unidadeDeConvenioNovo: o que a sincronização grava num convênio que acabou de chegar", () => {
  it("com a marca da Sabin, Albert Sabin", () => {
    expect(unidadeDeConvenioNovo("Golden Cross - Unidade Sabin")).toBe("sabin");
    expect(unidadeDeConvenioNovo("Particular - U Sabin Boleto")).toBe("sabin");
  });

  it("sem sufixo reconhecível fica sem unidade, para alguém conferir (vira pendência)", () => {
    for (const nome of ["Golden Cross", "Unimed - Consultas 2", "Sabin Sinai - Dra. Nova", "Sabinópolis Saúde"]) {
      expect(unidadeDeConvenioNovo(nome), nome).toBeNull();
    }
  });
});
