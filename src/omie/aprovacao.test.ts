import { describe, expect, it } from "vitest";
import { lerRepasseNoOmie, rotuloDoApp, type RepasseNoOmie } from "./aprovacao";

const base: RepasseNoOmie = {
  chave: "HUB-RPM-STELLA-7-202701",
  profissional_id: 7,
  unidade: "stella",
  app: "stella",
  valor: "100.00",
  bloqueios: [],
  situacao: "nova",
  erro: null,
  codigo_omie: null,
  envio_ligado: true,
  decisao: "aprovado",
  motivo: null,
  decidido_em: "2027-01-25T12:00:00Z",
  decidido_por: "Raíssa",
};
const com = (x: Partial<RepasseNoOmie>) => lerRepasseNoOmie({ ...base, ...x });

describe("estado do repasse no Omie (issue 51)", () => {
  it("sem aprovação espera aprovação e não deixa enviar", () => {
    const l = com({ bloqueios: ["sem_aprovacao"], decisao: null });
    expect(l).toMatchObject({ estado: "pendente", aprovavel: true, enviavel: false, detalhe: null });
  });

  it("espera aprovação e mostra o que mais falta, para quem aprova saber", () => {
    const l = com({ bloqueios: ["medico_sem_pj", "sem_aprovacao"] });
    expect(l).toMatchObject({ estado: "pendente", aprovavel: true, enviavel: false });
    expect(l.detalhe).toBe("Médico sem CNPJ ou CPF no Hub.");
  });

  it("devolvido mostra o motivo e ainda pode ser aprovado", () => {
    const l = com({ bloqueios: ["devolvido"], decisao: "devolvido", motivo: "Conferir o lote 12" });
    expect(l).toMatchObject({ estado: "devolvido", aprovavel: true, enviavel: false, detalhe: "Motivo: Conferir o lote 12" });
  });

  it("aprovado e pronto deixa enviar", () => {
    expect(com({})).toMatchObject({ estado: "aprovado", aprovavel: false, enviavel: true, detalhe: null });
  });

  it("aprovado com falta de cadastro fica bloqueado, com o que falta", () => {
    const l = com({ bloqueios: ["conta_corrente"] });
    expect(l).toMatchObject({ estado: "bloqueado", enviavel: false, detalhe: "Sem conta corrente da unidade." });
  });

  it("aprovado com o envio do app desligado não deixa enviar", () => {
    expect(com({ envio_ligado: false })).toMatchObject({ estado: "bloqueado", enviavel: false, detalhe: "O envio deste app está desligado." });
  });

  it("erro do Omie aparece na linha e o envio pode ser tentado de novo", () => {
    const l = com({ situacao: "erro", erro: "Cliente não encontrado" });
    expect(l).toMatchObject({ estado: "aprovado", enviavel: true, detalhe: "O Omie recusou: Cliente não encontrado" });
  });

  it("enviado e pago no Omie mostra a data da baixa (issue 28)", () => {
    expect(com({ situacao: "enviado", pago_em: "2027-01-25" })).toMatchObject({ estado: "pago", rotulo: "Pago no Omie", detalhe: "em 25/01/2027", enviavel: false });
  });

  it("enviado não tem botão, mesmo que o banco ainda diga sem aprovação", () => {
    expect(com({ situacao: "enviado", bloqueios: ["sem_aprovacao"] })).toMatchObject({ estado: "enviado", aprovavel: false, enviavel: false });
  });

  it("mudou no ProDoctor depois do envio pede nova aprovação", () => {
    const l = com({ situacao: "mudou", bloqueios: ["sem_aprovacao"] });
    expect(l).toMatchObject({ estado: "pendente", aprovavel: true, detalhe: "Mudou no ProDoctor depois do envio." });
  });

  it("mudou depois de pago não tem botão", () => {
    expect(com({ situacao: "mudou_com_baixa" })).toMatchObject({ estado: "mudou", aprovavel: false, enviavel: false });
  });

  it("rótulo do app", () => {
    expect(rotuloDoApp("sabin")).toBe("Sabin");
    expect(rotuloDoApp(null)).toBe("Sem unidade");
  });
});
