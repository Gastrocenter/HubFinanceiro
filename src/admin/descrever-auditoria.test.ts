import { describe, expect, it } from "vitest";
import { alvoDoEvento, camposDoEvento, codigosDoEvento, quemFez, rotuloDaAcao, type EventoDoLog, type NomesDaAuditoria } from "./descrever-auditoria";

const nomes: NomesDaAuditoria = {
  usuarios: new Map([["abc", "Ana Lima"]]),
  cadastros: new Map([["convenio|99", "Convênio Teste"]]),
  omie: new Map([["sabin|2.11.86", "Assistência médica"]]),
};
const evento = (detalhes: unknown, resto: Partial<EventoDoLog> = {}): EventoDoLog => ({ acao: "x", entidade: null, entidade_id: null, detalhes, ...resto });
const alvo = (detalhes: unknown, resto?: Partial<EventoDoLog>) => alvoDoEvento(evento(detalhes, resto), nomes);

describe("rotuloDaAcao", () => {
  it("traduz a ação conhecida", () => expect(rotuloDaAcao("login")).toBe("Entrou no Hub"));
  it("ação sem texto próprio vira frase legível, não o nome técnico", () => expect(rotuloDaAcao("algo_novo_feito")).toBe("Algo novo feito"));
});

describe("alvoDoEvento", () => {
  it("sem detalhe não inventa nada", () => {
    expect(alvo({})).toBe("");
    expect(alvo(null)).toBe("");
  });

  it("troca o código do Omie pelo nome, e diz quando não achou", () => {
    expect(alvo({ app: "sabin", item: "Assistência", antes: null, depois: "2.11.86", natureza: "pagar" })).toBe("Assistência · agora “Assistência médica” · Sabin");
    expect(alvo({ app: "sabin", item: "Energia", antes: "2.11.86", depois: "9.1" })).toBe("Energia · de “Assistência médica” para “código 9.1” · Sabin");
  });

  it("unidade tirada e nome interno viram texto de gente", () => {
    expect(alvo({ nome: "Convênio X", antes: "stella", depois: null })).toBe("Convênio X · era “Stella Central”, agora nenhum");
    expect(alvo({ nome: "Convênio X", antes: null, depois: "nao_se_aplica" })).toBe("Convênio X · agora “Não se aplica”");
    expect(alvo({ item: "Sobreaviso", antes: null, depois: "despesa_com_pessoal" })).toBe("Sobreaviso · agora “Despesa com pessoal”");
  });

  it("usa o nome do usuário e do cadastro quando o log só tem o código", () => {
    expect(alvo({ perfil: "financeiro" }, { entidade: "perfis_usuarios", entidade_id: "abc" })).toBe("Ana Lima · Financeiro");
    expect(alvo({ empresa: "STELLA_CENTRAL" }, { entidade: "convenio", entidade_id: "99" })).toBe("Convênio Teste");
  });

  it("conta enviada: cliente, número e valor, sem a chave interna", () => {
    expect(
      alvo({ app: "sabin", antes: null, chave: "PD-STELLA_CENTRAL-1-47798", depois: { cliente: "Convênio|Saúde Teste", valor: "2392.63" }, payload: { a: 1 } }),
    ).toBe("Saúde Teste · conta nº 47798 · R$ 2.392,63 · Sabin");
  });

  it("erro do Omie sem o código do sistema dele", () => {
    expect(alvo({ app: "sabin", chave: "PD-X-1-9", erro: "Não foi possível criar: Omie respondeu 500 em UpsertCliente: ERROR: Não permite alterações. (SOAP-ENV:Client-9037)" })).toBe(
      "Conta nº 9 · Sabin · Não foi possível criar: Não permite alterações.",
    );
  });

  it("sincronização: mês e quantidades, sem os zeros", () => {
    expect(alvo({ mes: "2026-12", empresa: "STELLA_CENTRAL", sumiram: 2, gravados: 94, voltaram: 0 })).toBe("Dez/2026 · 94 registros · 2 apagados");
  });

  it("ligar e desligar não repetem sim e não", () => expect(alvo({ app: "stella", antes: false, depois: true })).toBe("Stella Central"));
});

describe("camposDoEvento", () => {
  it("abre antes e depois, e deixa de fora o que é técnico", () => {
    expect(camposDoEvento({ antes: { cpf: null, razao_social: "Ana" }, depois: { cpf: "***.007.007-**" }, payload: { x: 1 }, codigo_omie: "1" }, nomes)).toEqual([
      { rotulo: "Antes: nome de quem recebe", valor: "Ana" },
      { rotulo: "Depois: CPF", valor: "***.007.007-**" },
    ]);
  });

  it("quando não havia nada antes, mostra só os dados novos", () => {
    expect(camposDoEvento({ antes: null, chave: "PD-X-1-9", depois: { valor: "10.00", item: "receber:Consulta" } }, nomes)).toEqual([
      { rotulo: "Conta", valor: "nº 9" },
      { rotulo: "Valor", valor: "R$ 10,00" },
      { rotulo: "Item do plano", valor: "Consulta" },
    ]);
  });

  it("antes vazio aparece, porque diz que não havia nada", () => {
    expect(camposDoEvento({ antes: null, depois: "Imposto", eh_medico: false }, nomes)).toEqual([
      { rotulo: "Antes", valor: "nenhum" },
      { rotulo: "Depois", valor: "Imposto" },
      { rotulo: "É médico", valor: "não" },
    ]);
  });
});

it("codigosDoEvento lista só código do Omie, com o app", () => {
  expect(codigosDoEvento({ app: "sabin", antes: null, depois: "2.11.86" })).toEqual([{ app: "sabin", codigo: "2.11.86" }]);
  expect(codigosDoEvento({ app: "sabin", antes: null, depois: "2027-01-01" })).toEqual([]);
  expect(codigosDoEvento({ antes: null, depois: "123" })).toEqual([]);
});

it("quemFez usa o nome, e distingue o Hub de usuário removido", () => {
  expect(quemFez("abc", nomes.usuarios)).toBe("Ana Lima");
  expect(quemFez(null, nomes.usuarios)).toBe("Hub");
  expect(quemFez("zzz", nomes.usuarios)).toBe("Usuário removido");
});
