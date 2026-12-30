import { describe, expect, it } from "vitest";
import { ErroDoOmie, type ClienteOmie } from "@/conectores/omie/cliente";
import type { TituloDaFila } from "./envio";
import { enviarAoOmie, MAXIMO_POR_ENVIO, pedidoDeCancelamento, textoDoResultado, type RepositorioDoEnvio } from "./enviar";

const titulo = (t: Partial<TituloDaFila> = {}): TituloDaFila => ({
  chave: "PD-EMPRESA_A-1-100",
  app: "stella",
  unidade: "stella",
  natureza: "pagar",
  tipo: "conta",
  contas: [10],
  numeros: ["100"],
  vencimento: "2026-12-10",
  valor: "150.5",
  natureza_do_plano: "despesa",
  item: "Energia",
  categoria: "Utilidades",
  codigo_categoria: "2.01.03",
  codigo_departamento: "9001",
  id_conta_corrente: "7001",
  cliente_nome: "Fornecedor A",
  cliente_codigo_omie: null,
  cliente_integracao: "HUB-ABC",
  cliente_documento: null,
  cliente_a_criar: true,
  bloqueios: [],
  situacao: "nova",
  origem: null,
  enviado: null,
  codigo_omie: null,
  erro: null,
  envio_ligado: true,
  ...t,
});

type Chamada = { app: string; servico: string; call: string; param: Record<string, unknown> };

function cenario(fila: TituloDaFila[], responder: (c: Chamada) => unknown = () => ({})) {
  const chamadas: Chamada[] = [];
  const envios: Parameters<RepositorioDoEnvio["registrarEnvio"]>[0][] = [];
  const cadastros: Parameters<RepositorioDoEnvio["registrarCadastroCriado"]>[0][] = [];
  let proximo = 1000;
  const repositorio: RepositorioDoEnvio = {
    lerFila: async (chaves) => fila.filter((t) => chaves.includes(t.chave)),
    lerFavorecido: async () => null,
    registrarEnvio: async (r) => void envios.push(r),
    registrarCadastroCriado: async (r) => void cadastros.push(r),
  };
  const clienteDoApp = (app: string): ClienteOmie => ({
    chamar: async (servico, call, param) => {
      const c = { app, servico, call, param };
      chamadas.push(c);
      const r = responder(c);
      if (r !== undefined && r !== null && Object.keys(r as object).length > 0) return r;
      return call === "UpsertCliente" ? { codigo_cliente_omie: proximo++ } : { codigo_lancamento_omie: proximo++, codigo_status: "0" };
    },
  });
  return { chamadas, envios, cadastros, repositorio, clienteDoApp };
}

describe("envio ao Omie (issue 26)", () => {
  it("cria o cadastro uma vez, envia cada título e grava o código", async () => {
    const c = cenario([titulo(), titulo({ chave: "PD-EMPRESA_A-1-101", contas: [11], numeros: ["101"] })]);
    const r = await enviarAoOmie({ chaves: ["PD-EMPRESA_A-1-100", "PD-EMPRESA_A-1-101"], ...c });

    expect(r).toEqual({ enviados: ["PD-EMPRESA_A-1-100", "PD-EMPRESA_A-1-101"], erros: [], ignorados: [] });
    expect(c.chamadas.map((x) => x.call)).toEqual(["UpsertCliente", "UpsertContaPagar", "UpsertContaPagar"]);
    expect(c.cadastros).toEqual([{ app: "stella", integracao: "HUB-ABC", codigoOmie: "1000", nome: "Fornecedor A" }]);
    expect(c.envios.map((e) => [e.titulo.chave, e.codigoOmie, e.erro])).toEqual([
      ["PD-EMPRESA_A-1-100", "1001", null],
      ["PD-EMPRESA_A-1-101", "1002", null],
    ]);
    expect(c.envios[0].payload?.codigo_lancamento_integracao).toBe("PD-EMPRESA_A-1-100");
  });

  it("relê a fila: bloqueado, chave desligada ou fora da fila não vai e nada é gravado", async () => {
    const c = cenario([
      titulo({ chave: "PD-X-1-1", bloqueios: ["categoria"] }),
      titulo({ chave: "PD-X-1-2", envio_ligado: false }),
    ]);
    const r = await enviarAoOmie({ chaves: ["PD-X-1-1", "PD-X-1-2", "PD-X-1-3"], ...c });
    expect(r.enviados).toEqual([]);
    expect(r.ignorados.map((i) => i.motivo)).toEqual([
      "Sem categoria do Omie ligada.",
      "O envio deste app está desligado.",
      "Não está mais na fila.",
    ]);
    expect(c.chamadas).toEqual([]);
    expect(c.envios).toEqual([]);
  });

  it("erro do Omie fica gravado no título, que continua na fila; os outros seguem", async () => {
    const c = cenario(
      [titulo({ cliente_a_criar: false, cliente_codigo_omie: "5" }), titulo({ chave: "PD-X-1-2", cliente_a_criar: false, cliente_codigo_omie: "5" })],
      (x) => {
        if (x.param.codigo_lancamento_integracao === "PD-EMPRESA_A-1-100") throw new ErroDoOmie(500, "UpsertContaPagar", "SOAP-ENV:Client-5", "Categoria inválida");
      },
    );
    const r = await enviarAoOmie({ chaves: ["PD-EMPRESA_A-1-100", "PD-X-1-2"], ...c });
    expect(r.enviados).toEqual(["PD-X-1-2"]);
    expect(r.erros).toHaveLength(1);
    expect(r.erros[0].erro).toMatch(/Categoria inválida/);
    expect(c.envios[0]).toMatchObject({ codigoOmie: null, erro: expect.stringMatching(/Categoria inválida/) });
    expect(c.envios[0].payload).not.toBeNull();
  });

  it("cadastro que não nasce derruba só os títulos dele", async () => {
    const c = cenario(
      [titulo(), titulo({ chave: "PD-X-1-2", cliente_integracao: "HUB-OUTRO", cliente_a_criar: false, cliente_codigo_omie: null })],
      (x) => {
        if (x.call === "UpsertCliente") throw new ErroDoOmie(500, "UpsertCliente", undefined, "Razão social inválida");
      },
    );
    const r = await enviarAoOmie({ chaves: ["PD-EMPRESA_A-1-100", "PD-X-1-2"], ...c });
    expect(r.enviados).toEqual(["PD-X-1-2"]);
    expect(r.erros[0].erro).toMatch(/Não foi possível criar "Fornecedor A"/);
    expect(c.chamadas.filter((x) => x.call === "UpsertContaPagar")).toHaveLength(1);
  });

  it("app sem credencial vira erro gravado em cada título dele", async () => {
    const c = cenario([titulo({ app: "sabin" })]);
    const r = await enviarAoOmie({
      chaves: ["PD-EMPRESA_A-1-100"],
      repositorio: c.repositorio,
      clienteDoApp: () => {
        throw new Error("Credencial do Omie ausente");
      },
    });
    expect(r.erros).toEqual([{ chave: "PD-EMPRESA_A-1-100", erro: "Credencial do Omie ausente" }]);
    expect(c.envios).toHaveLength(1);
  });

  it("a receber vai por UpsertContaReceber no app do título", async () => {
    const c = cenario([titulo({ natureza: "receber", app: "sabin", cliente_a_criar: false })]);
    await enviarAoOmie({ chaves: ["PD-EMPRESA_A-1-100"], ...c });
    expect(c.chamadas).toMatchObject([{ app: "sabin", servico: "financas/contareceber", call: "UpsertContaReceber" }]);
  });

  it("recusa lote grande demais", async () => {
    const c = cenario([]);
    const chaves = Array.from({ length: MAXIMO_POR_ENVIO + 1 }, (_, i) => `PD-X-1-${i}`);
    await expect(enviarAoOmie({ chaves, ...c })).rejects.toThrow(/no máximo/);
  });

  it("resume o resultado para o aviso", () => {
    expect(textoDoResultado({ enviados: ["a"], erros: [], ignorados: [] })).toBe("1 título enviado ao Omie.");
    expect(textoDoResultado({ enviados: [], erros: [{ chave: "a", erro: "x" }, { chave: "b", erro: "y" }], ignorados: [{ chave: "c", motivo: "z" }] })).toBe(
      "0 títulos enviados ao Omie. 2 com erro, continuam na fila: x (e outros) 1 não foram: z",
    );
  });
});

describe("cancelamento no Omie", () => {
  it("a pagar é excluída, a receber é cancelada", () => {
    expect(pedidoDeCancelamento({ chave: "c", natureza: "pagar", codigo_omie: "77" })).toEqual({
      servico: "financas/contapagar",
      call: "ExcluirContaPagar",
      param: { codigo_lancamento_omie: 77 },
    });
    expect(pedidoDeCancelamento({ chave: "c", natureza: "receber", codigo_omie: "78" }).param).toEqual({ chave_lancamento: 78 });
    expect(() => pedidoDeCancelamento({ chave: "c", natureza: "pagar", codigo_omie: null })).toThrow();
  });

  it("o Pix aprovado vai no título, não fica guardado no Hub, e a mudança depois da aprovação segura o envio", async () => {
    const pagar = titulo({ chave: "PD-A-1-1", cliente_a_criar: false });
    const c = cenario([pagar]);
    c.repositorio.lerFavorecido = async () => ({ forma: "pix", chave: "a@b.com" });
    await enviarAoOmie({ chaves: ["PD-A-1-1"], repositorio: c.repositorio, clienteDoApp: c.clienteDoApp });
    expect(c.chamadas[0].param).toMatchObject({ cnab_integracao_bancaria: { finalidade_transferencia: "01.3", pix_qrcode: "a@b.com" } });
    expect(JSON.stringify(c.envios)).not.toContain("a@b.com");

    const d = cenario([pagar]);
    d.repositorio.lerFavorecido = async () => {
      throw new Error("mudou depois da aprovação");
    };
    const r = await enviarAoOmie({ chaves: ["PD-A-1-1"], repositorio: d.repositorio, clienteDoApp: d.clienteDoApp });
    expect(d.chamadas).toHaveLength(0);
    expect(r.erros).toEqual([{ chave: "PD-A-1-1", erro: "mudou depois da aprovação" }]);
  });
});
