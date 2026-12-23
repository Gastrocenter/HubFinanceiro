import { describe, expect, it } from "vitest";
import { lerContaDoHub, lerContaNova, mudancasDaContaDoHub, numeroNaTela, valorDigitado } from "./conta-do-hub";

const CAMPOS: Record<string, string> = {
  fornecedor: "  Papelaria   Central ",
  tipo: "Fornecedor",
  descricao: "Material de escritório",
  documento: "NF 123",
  item: "1.02.001.0008",
  valor: "1.234,56",
  vencimento: "2027-01-10",
  competencia: "2026-12-22",
  parcelas: "3",
};
const campo = (mudar: Record<string, string> = {}) => (nome: string) => ({ ...CAMPOS, ...mudar })[nome] ?? "";

describe("valorDigitado", () => {
  it.each([
    ["1.234,56", "1234.56"],
    ["1234,5", "1234.5"],
    ["1234.56", "1234.56"],
    ["R$ 10", "10"],
    ["0,30", "0.30"],
    ["007,00", "7.00"],
  ])("%s → %s", (texto, esperado) => expect(valorDigitado(texto)).toBe(esperado));

  it.each(["", "abc", "0", "0,00", "1,234", "1.23.4,00", "12,345", "-5", "1e3", "1234567890123"])("recusa %j", (texto) =>
    expect(valorDigitado(texto)).toBeNull(),
  );
});

describe("lerContaDoHub", () => {
  it("limpa os campos e converte o valor", () => {
    expect(lerContaDoHub(campo())).toEqual({
      ok: true,
      conta: {
        fornecedor: "Papelaria Central",
        tipo: "Fornecedor",
        descricao: "Material de escritório",
        documento: "NF 123",
        item: "1.02.001.0008",
        valor: "1234.56",
        vencimento: "2027-01-10",
        competencia: "2026-12-22",
      },
    });
  });

  it.each([
    [{ fornecedor: " " }, "Escreva o fornecedor."],
    [{ tipo: "Paciente" }, "Escolha o tipo de fornecedor."],
    [{ descricao: "" }, "Escreva a descrição."],
    [{ item: "1.01.001.0001" }, "Escolha o item do plano."],
    [{ valor: "0" }, "Valor inválido. Use, por exemplo, 1.234,56."],
    [{ vencimento: "" }, "Escolha o vencimento."],
    [{ competencia: "22/12/2026" }, "Escolha a competência."],
  ])("recusa %j", (mudar, erro) => expect(lerContaDoHub(campo(mudar))).toEqual({ ok: false, erro }));
});

describe("lerContaNova", () => {
  it("lê as parcelas, com 1 quando vazio", () => {
    expect(lerContaNova(campo()).ok && lerContaNova(campo()).ok).toBe(true);
    const sem = lerContaNova(campo({ parcelas: "" }));
    expect(sem.ok && sem.conta.parcelas).toBe("1");
  });

  it.each(["0", "25", "2.5", "x"])("recusa %j parcelas", (parcelas) =>
    expect(lerContaNova(campo({ parcelas }))).toEqual({ ok: false, erro: "Parcelas: de 1 a 24." }),
  );
});

describe("numeroNaTela", () => {
  it("põe HUB- só na conta do Hub", () => {
    expect(numeroNaTela("HUB", "12")).toBe("HUB-12");
    expect(numeroNaTela("1", "12")).toBe("12");
  });
});

describe("mudancasDaContaDoHub", () => {
  it("só quem lançou, antes de aprovar e de ir ao Omie", () => {
    expect(mudancasDaContaDoHub({ lancadaPorMim: true, aprovacao: "esperando", envio: null })).toEqual({ editar: true, excluir: true });
    expect(mudancasDaContaDoHub({ lancadaPorMim: true, aprovacao: "devolvida", envio: null })).toEqual({ editar: true, excluir: true });
    expect(mudancasDaContaDoHub({ lancadaPorMim: false, aprovacao: "esperando", envio: null })).toEqual({ editar: false, excluir: false });
    expect(mudancasDaContaDoHub({ lancadaPorMim: true, aprovacao: "aprovada", envio: null })).toEqual({ editar: false, excluir: false });
    expect(mudancasDaContaDoHub({ lancadaPorMim: true, aprovacao: "esperando", envio: "enviado" })).toEqual({ editar: false, excluir: false });
  });

  it("depois de um envio cancelado, edita mas não exclui (o histórico do envio fica)", () => {
    expect(mudancasDaContaDoHub({ lancadaPorMim: true, aprovacao: "devolvida", envio: "cancelado" })).toEqual({ editar: true, excluir: false });
  });
});
