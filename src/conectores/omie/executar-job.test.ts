import { describe, expect, it } from "vitest";
import type { Relogio } from "@/conectores/prodoctor/limitador";
import { ErroDoOmie, type ClienteOmie } from "./cliente";
import type { BaixaDoOmie } from "./baixas";
import { executarJobOmie, type JobOmie, type RegistroLido, type RepositorioOmie } from "./executar-job";

const relogio: Relogio = { agora: () => 0, esperar: async () => {} };

function repositorioEmMemoria() {
  const estado = {
    paginas: [] as { pagina: number; pedido: Record<string, unknown> }[],
    registros: new Map<string, RegistroLido>(),
    excluidos: [] as string[],
    baixas: [] as BaixaDoOmie[],
    ausentesMarcados: 0,
    proxima: 1,
    concluido: false,
    erros: [] as { mensagem: string; definitivo: boolean }[],
  };
  const repo: RepositorioOmie = {
    salvarPagina: async (_job, pagina, pedido) => void estado.paginas.push({ pagina, pedido }),
    gravarRegistros: async (_job, _tipo, rs) => rs.forEach((r) => estado.registros.set(r.codigoOmie, r)),
    marcarExcluido: async (_job, _tipo, codigo) => void estado.excluidos.push(codigo),
    gravarBaixas: async (_job, bs) => void estado.baixas.push(...bs),
    marcarAusentes: async () => ++estado.ausentesMarcados,
    avancar: async (_id, p) => void (estado.proxima = p),
    concluir: async () => void (estado.concluido = true),
    registrarErro: async (_id, mensagem, definitivo) => void estado.erros.push({ mensagem, definitivo }),
  };
  return { repo, estado };
}

function clienteFalso(respostas: (unknown | Error)[]) {
  const chamadas: { call: string; param: Record<string, unknown> }[] = [];
  let i = 0;
  const cliente: ClienteOmie = {
    chamar: async (_servico, call, param) => {
      chamadas.push({ call, param });
      const r = respostas[i++];
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return { cliente, chamadas };
}

const job = (j: Partial<JobOmie> = {}): JobOmie => ({
  id: "1", app: "stella", tipo: "conta_pagar", modo: "listar", filtro: {}, completa: false, proximaPagina: 1, ...j,
});
const pagina = (n: number, total: number, codigos: number[]) => ({
  pagina: n,
  total_de_paginas: total,
  conta_pagar_cadastro: codigos.map((c) => ({ codigo_lancamento_omie: c })),
});

describe("executarJobOmie: listar", () => {
  it("lê até a última página, guarda o bruto de cada uma e grava os registros", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const { cliente, chamadas } = clienteFalso([pagina(1, 2, [1, 2]), pagina(2, 2, [3])]);
    expect(await executarJobOmie(job(), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("concluido");
    expect(chamadas.map((c) => c.param.pagina)).toEqual([1, 2]);
    expect(estado.paginas.map((p) => p.pagina)).toEqual([1, 2]);
    expect([...estado.registros.keys()]).toEqual(["1", "2", "3"]);
    expect(estado.concluido).toBe(true);
    expect(estado.ausentesMarcados).toBe(0);
  });

  it("'não existem registros' termina a lista; listagem completa marca os ausentes", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const fim = new ErroDoOmie(500, "ListarCategorias", "SOAP-ENV:Client-5113", "ERROR: Não existem registros para a página [1]!");
    const { cliente } = clienteFalso([fim]);
    expect(await executarJobOmie(job({ tipo: "categoria", completa: true }), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("concluido");
    expect(estado.ausentesMarcados).toBe(1);
  });

  it("movimentos não viram registro: viram a baixa de cada título (issue 28)", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const titulo = { detalhes: { cNatureza: "P", nCodTitulo: 7, dDtPagamento: "15/01/2027" }, resumo: { cLiquidado: "S", nValPago: 10 } };
    const { cliente } = clienteFalso([{ nPagina: 1, nTotPaginas: 1, movimentos: [{ detalhes: {} }, titulo] }]);
    await executarJobOmie(job({ tipo: "movimento" }), { cliente, repositorio: repo, relogio, prazoFinal: 1 });
    expect(estado.paginas).toHaveLength(1);
    expect(estado.registros.size).toBe(0);
    expect(estado.baixas).toMatchObject([{ codigoTitulo: "7", valorPago: "10", dataBaixa: "2027-01-15" }]);
  });

  it("depois do prazo pausa sem começar página nova, e continua de onde parou", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const { cliente, chamadas } = clienteFalso([pagina(3, 3, [9])]);
    expect(await executarJobOmie(job({ proximaPagina: 3 }), { cliente, repositorio: repo, relogio, prazoFinal: 0 })).toBe("pausado");
    expect(chamadas).toHaveLength(0);
    expect(await executarJobOmie(job({ proximaPagina: 3 }), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("concluido");
    expect(chamadas[0].param.pagina).toBe(3);
    expect(estado.proxima).toBe(4);
  });

  it("limite de consumo pausa (volta na fila); pedido inválido falha", async () => {
    const a = repositorioEmMemoria();
    const limite = clienteFalso([new ErroDoOmie(429, "ListarContasPagar", undefined, "Too Many Requests")]);
    expect(await executarJobOmie(job(), { cliente: limite.cliente, repositorio: a.repo, relogio, prazoFinal: 1 })).toBe("pausado");
    expect(a.estado.erros[0].definitivo).toBe(false);

    const b = repositorioEmMemoria();
    const invalido = clienteFalso([new ErroDoOmie(500, "ListarContasPagar", undefined, "Tag [xpto] não faz parte da estrutura")]);
    expect(await executarJobOmie(job(), { cliente: invalido.cliente, repositorio: b.repo, relogio, prazoFinal: 1 })).toBe("falhou");
    expect(b.estado.erros[0].definitivo).toBe(true);
  });

  it("registro sem código falha, mas o bruto já ficou guardado", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const { cliente } = clienteFalso([{ pagina: 1, total_de_paginas: 1, conta_pagar_cadastro: [{ numero_documento: "x" }] }]);
    expect(await executarJobOmie(job(), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("falhou");
    expect(estado.paginas).toHaveLength(1);
  });
});

describe("executarJobOmie: consultar (aviso do webhook)", () => {
  it("consulta pelo código e grava o registro", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const { cliente, chamadas } = clienteFalso([{ codigo_lancamento_omie: 77, numero_documento: "NF 1" }]);
    expect(await executarJobOmie(job({ modo: "consultar", filtro: { codigo: "77" } }), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("concluido");
    expect(chamadas).toEqual([{ call: "ConsultarContaPagar", param: { codigo_lancamento_omie: 77 } }]);
    expect(estado.registros.get("77")?.descricao).toBe("NF 1");
  });

  it("registro que não existe mais é marcado excluído, nunca apagado", async () => {
    const { repo, estado } = repositorioEmMemoria();
    const { cliente } = clienteFalso([new ErroDoOmie(500, "ConsultarContaPagar", undefined, "Conta a pagar não cadastrada para o Código [77]")]);
    expect(await executarJobOmie(job({ modo: "consultar", filtro: { codigo: "77" } }), { cliente, repositorio: repo, relogio, prazoFinal: 1 })).toBe("concluido");
    expect(estado.excluidos).toEqual(["77"]);
  });
});
