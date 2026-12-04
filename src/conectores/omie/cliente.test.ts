import { describe, expect, it } from "vitest";
import type { Relogio } from "@/conectores/prodoctor/limitador";
import {
  ErroDeRedeOmie,
  ErroDoOmie,
  appsConfigurados,
  criarClienteOmie,
  ehFalhaPassageiraOmie,
  ehNaoEncontrado,
  ehSemRegistros,
} from "./cliente";

const relogio: Relogio = { agora: () => 0, esperar: async () => {} };
const ambiente = {
  OMIE_STELLA_APP_KEY: "chave-stella-teste",
  OMIE_STELLA_APP_SECRET: "segredo-stella-teste",
  OMIE_SABIN_APP_KEY: "chave-sabin-teste",
};

function fetchFalso(respostas: { status: number; corpo: unknown }[]) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  let i = 0;
  const fn = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    const r = respostas[Math.min(i++, respostas.length - 1)];
    return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fn, pedidos };
}

describe("criarClienteOmie", () => {
  it("manda POST no serviço com call, chave, segredo e o param numa lista", async () => {
    const f = fetchFalso([{ status: 200, corpo: { pagina: 1, total_de_paginas: 1, categoria_cadastro: [] } }]);
    const cliente = criarClienteOmie({ app: "stella", ambiente, fetch: f.fn, relogio });
    await cliente.chamar("geral/categorias", "ListarCategorias", { pagina: 1 });
    expect(f.pedidos[0].url).toBe("https://app.omie.com.br/api/v1/geral/categorias/");
    expect(f.pedidos[0].init.method).toBe("POST");
    expect(JSON.parse(String(f.pedidos[0].init.body))).toEqual({
      call: "ListarCategorias",
      app_key: "chave-stella-teste",
      app_secret: "segredo-stella-teste",
      param: [{ pagina: 1 }],
    });
  });

  it("sem credencial completa, diz qual variável falta", () => {
    expect(() => criarClienteOmie({ app: "sabin", ambiente, relogio })).toThrow("OMIE_SABIN_APP_SECRET");
  });

  it("a falha traz o faultstring e o código, nunca a chave nem o segredo", async () => {
    const f = fetchFalso([{ status: 500, corpo: { faultstring: "Chave chave-stella-teste inválida", faultcode: "SOAP-ENV:Client-102" } }]);
    const cliente = criarClienteOmie({ app: "stella", ambiente, fetch: f.fn, relogio });
    const erro = await cliente.chamar("geral/categorias", "ListarCategorias", {}).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDoOmie);
    expect((erro as Error).message).toContain("Client-102");
    expect((erro as Error).message).not.toContain("chave-stella-teste");
    // Credencial errada não é passageira: uma tentativa só.
    expect(f.pedidos).toHaveLength(1);
  });

  it("faultstring numa resposta 200 também é falha", async () => {
    const f = fetchFalso([{ status: 200, corpo: { faultstring: "ERROR: Não existem registros para a página [2]!" } }]);
    const cliente = criarClienteOmie({ app: "stella", ambiente, fetch: f.fn, relogio });
    const erro = await cliente.chamar("geral/categorias", "ListarCategorias", {}).catch((e: unknown) => e);
    expect(ehSemRegistros(erro)).toBe(true);
  });

  it("limite de consumo é refeito e passa na tentativa seguinte", async () => {
    const f = fetchFalso([
      { status: 429, corpo: { message: "Too Many Requests" } },
      { status: 200, corpo: { categoria_cadastro: [] } },
    ]);
    const cliente = criarClienteOmie({ app: "stella", ambiente, fetch: f.fn, relogio });
    await expect(cliente.chamar("geral/categorias", "ListarCategorias", {})).resolves.toEqual({ categoria_cadastro: [] });
    expect(f.pedidos).toHaveLength(2);
  });
});

describe("classificação das falhas do Omie", () => {
  const falha = (status: number, texto?: string) => new ErroDoOmie(status, "X", undefined, texto);

  it("passageiras: rede, 425, 429, 5xx de gateway e 500 de limite ou instabilidade", () => {
    expect(ehFalhaPassageiraOmie(new ErroDeRedeOmie("X", new Error("ECONNRESET")))).toBe(true);
    for (const s of [425, 429, 502, 503, 504]) expect(ehFalhaPassageiraOmie(falha(s)), String(s)).toBe(true);
    expect(ehFalhaPassageiraOmie(falha(500, "Consumo redundante detectado"))).toBe(true);
    expect(ehFalhaPassageiraOmie(falha(500, "Esta requisição já foi realizada"))).toBe(true);
    expect(ehFalhaPassageiraOmie(falha(500))).toBe(true);
  });

  it("definitivas: 500 de pedido inválido, 4xx e erro de programação", () => {
    expect(ehFalhaPassageiraOmie(falha(500, "É obrigatório o preenchimento da tag [pagina]"))).toBe(false);
    expect(ehFalhaPassageiraOmie(falha(406))).toBe(false);
    expect(ehFalhaPassageiraOmie(new TypeError("x"))).toBe(false);
  });

  it("'não existem registros' é fim de lista, não registro sumido", () => {
    const fim = falha(500, "ERROR: Não existem registros para a página [3]!");
    expect(ehSemRegistros(fim)).toBe(true);
    expect(ehNaoEncontrado(fim)).toBe(false);
    expect(ehNaoEncontrado(falha(500, "Conta a pagar não cadastrada para o Código [123]"))).toBe(true);
    expect(ehNaoEncontrado(falha(500, "Lançamento foi excluído"))).toBe(true);
  });
});

describe("appsConfigurados", () => {
  it("só os apps com chave e segredo, em minúsculas", () => {
    expect(appsConfigurados(ambiente)).toEqual(["stella"]);
    expect(appsConfigurados({ ...ambiente, OMIE_SABIN_APP_SECRET: "s" })).toEqual(["sabin", "stella"]);
    expect(appsConfigurados({ OMIE_WEBHOOK_TOKEN: "x" })).toEqual([]);
  });
});
