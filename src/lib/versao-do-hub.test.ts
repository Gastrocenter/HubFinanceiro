import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HUB_ATUALIZADO, motivoDaVersao, VERSAO_NAO_CONFERIDA } from "./versao-do-hub";

const producao = { VERCEL_ENV: "production", VERCEL_DEPLOYMENT_ID: "dpl_nova", VERCEL_PROJECT_PRODUCTION_URL: "hub.exemplo" };
const responde = (corpo: unknown, status = 200) => vi.fn(async () => Response.json(corpo, { status }));

describe("motivoDaVersao", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it("deixa passar quando a versão que atende é a que está no ar, lida sem cache", async () => {
    const buscar = responde({ versao: "dpl_nova" });
    expect(await motivoDaVersao(producao, buscar)).toBeNull();
    expect(buscar).toHaveBeenCalledWith("https://hub.exemplo/api/versao", expect.objectContaining({ cache: "no-store" }));
  });

  it("recusa a página aberta em outra versão", async () => {
    expect(await motivoDaVersao({ ...producao, VERCEL_DEPLOYMENT_ID: "dpl_velha" }, responde({ versao: "dpl_nova" }))).toBe(HUB_ATUALIZADO);
  });

  it("recusa quando não dá para conferir", async () => {
    const semRede = vi.fn(async () => Promise.reject(new Error("sem rede")));
    expect(await motivoDaVersao(producao, semRede)).toBe(VERSAO_NAO_CONFERIDA);
    expect(await motivoDaVersao(producao, responde({}, 500))).toBe(VERSAO_NAO_CONFERIDA);
    expect(await motivoDaVersao(producao, responde({ versao: null }))).toBe(VERSAO_NAO_CONFERIDA);
    expect(await motivoDaVersao({ ...producao, VERCEL_DEPLOYMENT_ID: undefined }, responde({ versao: "dpl_nova" }))).toBe(VERSAO_NAO_CONFERIDA);
  });

  it("não trava nem consulta fora da produção", async () => {
    const buscar = responde({ versao: "dpl_nova" });
    expect(await motivoDaVersao({}, buscar)).toBeNull();
    expect(await motivoDaVersao({ ...producao, VERCEL_ENV: "preview" }, buscar)).toBeNull();
    expect(buscar).not.toHaveBeenCalled();
  });
});
