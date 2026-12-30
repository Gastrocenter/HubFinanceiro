import { describe, expect, it } from "vitest";
import type { TituloDaFila } from "./envio";
import type { RepositorioDoEnvio } from "./enviar";
import { processarFilaDeEnvio, type PedidoDeEnvio, type ResultadoDoPedido } from "./processar-fila";

const titulo = (t: Partial<TituloDaFila> = {}): TituloDaFila => ({
  chave: "PD-A-1-1",
  app: "stella",
  unidade: "stella",
  natureza: "receber",
  tipo: "conta",
  contas: [1],
  numeros: ["1"],
  vencimento: "2027-01-10",
  valor: "100",
  natureza_do_plano: "receber",
  item: "Consultas",
  categoria: "Consultas",
  codigo_categoria: "1.01.01",
  codigo_departamento: "9",
  id_conta_corrente: "7",
  cliente_nome: "Convênio A",
  cliente_codigo_omie: "5",
  cliente_integracao: null,
  cliente_documento: null,
  cliente_a_criar: false,
  bloqueios: [],
  situacao: "nova",
  origem: { valor: "100.00" },
  enviado: null,
  codigo_omie: null,
  erro: null,
  envio_ligado: true,
  ...t,
});
const pedido = (chave: string, p: Partial<PedidoDeEnvio> = {}): PedidoDeEnvio => ({ chave, origem: { valor: "100.00" }, pedidoPor: null, ...p });

function cenario(lotes: PedidoDeEnvio[][], titulos: TituloDaFila[], chamar: () => Promise<unknown> = async () => ({ codigo_lancamento_omie: 1 })) {
  const concluidos: ResultadoDoPedido[] = [];
  const usuarios: (string | null)[] = [];
  let chamadas = 0;
  const repositorio: RepositorioDoEnvio = {
    lerFila: async (chaves) => titulos.filter((t) => chaves.includes(t.chave)),
    lerFavorecido: async () => null,
    registrarEnvio: async () => {},
    registrarCadastroCriado: async () => {},
  };
  return {
    concluidos,
    usuarios,
    chamadas: () => chamadas,
    deps: {
      fila: { reivindicar: async () => lotes.shift() ?? [], concluir: async (r: ResultadoDoPedido[]) => void concluidos.push(...r) },
      repositorioDe: (u: string | null) => (usuarios.push(u), repositorio),
      clienteDoApp: () => ({ chamar: () => (chamadas++, chamar()) }),
      prazoFinal: 100,
      agora: () => 0,
    },
  };
}

describe("fila de envio ao Omie (issue 57)", () => {
  it("envia lote a lote até esvaziar, cada um em nome de quem pediu", async () => {
    const c = cenario([[pedido("PD-A-1-1")], [pedido("PD-A-1-2", { pedidoPor: "u1" })]], [titulo(), titulo({ chave: "PD-A-1-2" })]);
    expect(await processarFilaDeEnvio(c.deps)).toEqual({ enviados: 2, erros: 0, descartados: 0 });
    expect(c.usuarios).toEqual([null, "u1"]);
    expect(c.concluidos.map((r) => r.resultado)).toEqual(["enviado", "enviado"]);
  });

  it("não manda o que mudou desde o pedido, nem o que já está no Omie e mudou no ProDoctor", async () => {
    const c = cenario(
      [[pedido("PD-A-1-1"), pedido("PD-A-1-2")]],
      [titulo({ origem: { valor: "200.00" } }), titulo({ chave: "PD-A-1-2", situacao: "mudou" })],
    );
    expect(await processarFilaDeEnvio(c.deps)).toEqual({ enviados: 0, erros: 0, descartados: 2 });
    expect(c.chamadas()).toBe(0);
    expect(c.concluidos.every((r) => r.motivo === "Mudou no ProDoctor depois de entrar na fila.")).toBe(true);
  });

  it("não manda título sem aprovação, com o envio desligado ou que saiu da fila", async () => {
    const c = cenario(
      [[pedido("PD-A-1-1"), pedido("PD-A-1-2"), pedido("PD-A-1-3")]],
      [titulo({ natureza: "pagar", bloqueios: ["sem_aprovacao"] }), titulo({ chave: "PD-A-1-2", envio_ligado: false })],
    );
    await processarFilaDeEnvio(c.deps);
    expect(c.chamadas()).toBe(0);
    expect(c.concluidos.map((r) => [r.resultado, r.motivo])).toEqual([
      ["descartado", "Esperando aprovação."],
      ["descartado", "O envio deste app está desligado."],
      ["descartado", "Não está mais na fila."],
    ]);
  });

  it("a recusa do Omie volta como erro, com o motivo", async () => {
    const c = cenario([[pedido("PD-A-1-1")]], [titulo()], async () => {
      throw new Error("Categoria inválida");
    });
    expect(await processarFilaDeEnvio(c.deps)).toMatchObject({ erros: 1 });
    expect(c.concluidos).toEqual([{ chave: "PD-A-1-1", resultado: "erro", motivo: "Categoria inválida" }]);
  });

  it("depois do prazo não pega lote novo", async () => {
    const c = cenario([[pedido("PD-A-1-1")]], [titulo()]);
    await processarFilaDeEnvio({ ...c.deps, agora: () => 100 });
    expect(c.concluidos).toEqual([]);
  });
});
