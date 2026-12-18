import { describe, expect, it } from "vitest";
import { buscaPara, menuPara } from "./menu";
import { guiaPara, PALAVRAS_DO_HUB } from "./primeiros-passos";
import type { Perfil } from "./permissoes";

const titulos = (perfis: Perfil[]) => guiaPara(perfis).flatMap((m) => m.passos.map((p) => p.titulo));
const hrefsDoGuia = (perfis: Perfil[]) => guiaPara(perfis).flatMap((m) => m.passos.map((p) => p.href));
const hrefsDoMenu = (perfis: Perfil[]) => menuPara(perfis).flatMap((s) => s.itens.map((i) => i.href));

describe("guiaPara", () => {
  it("restrito só tem o passo do Dashboard", () => {
    expect(titulos(["restrito"])).toEqual(["Veja como está o mês"]);
    expect(guiaPara(["restrito"]).map((m) => m.titulo)).toEqual(["Todo dia"]);
  });

  it("aprovador acompanha, mas não revisa cadastro, não envia ao Omie nem administra", () => {
    const t = titulos(["aprovador"]);
    expect(t).toContain("Acompanhe o repasse dos médicos");
    expect(t).not.toContain("Revise os cadastros novos");
    expect(t).not.toContain("Envie as contas ao Omie");
    expect(t).not.toContain("Dê acesso a quem precisa");
  });

  it("financeiro revisa e envia ao Omie, mas não administra usuários nem a auditoria", () => {
    const t = titulos(["financeiro"]);
    expect(t).toContain("Revise os cadastros novos");
    expect(t).toContain("Envie as contas ao Omie");
    expect(t).not.toContain("Dê acesso a quem precisa");
    expect(t).not.toContain("Consulte quem fez o quê");
  });

  it("admin vê o guia inteiro, com o momento de administração", () => {
    expect(guiaPara(["admin"]).map((m) => m.titulo)).toEqual(["Todo dia", "Toda semana", "Quando o Hub pedir", "Só para a administração"]);
  });

  it("a numeração segue a ordem e conta só o que a pessoa vê", () => {
    const numeros = guiaPara(["aprovador"]).flatMap((m) => m.passos.map((p) => p.numero));
    expect(numeros).toEqual(numeros.map((_, i) => i + 1));
  });

  it("sem perfil não há guia", () => {
    expect(guiaPara([])).toEqual([]);
  });

  it("todo link do guia é uma tela que o menu daquele perfil abre", () => {
    for (const perfis of [["admin"], ["financeiro"], ["aprovador"], ["restrito"]] as Perfil[][]) {
      for (const href of hrefsDoGuia(perfis)) expect(hrefsDoMenu(perfis)).toContain(href);
    }
  });

  it("o guia não vaza a permissão: nenhum passo aparece só para quem o menu esconde", () => {
    expect(hrefsDoGuia(["restrito"]).every((h) => h === "/dashboard")).toBe(true);
  });
});

describe("a própria tela de primeiros passos", () => {
  it("fica no menu e na busca de todo perfil", () => {
    for (const perfis of [["admin"], ["financeiro"], ["aprovador"], ["restrito"]] as Perfil[][]) {
      expect(hrefsDoMenu(perfis)).toContain("/primeiros-passos");
      expect(buscaPara(perfis).flatMap((g) => g.destinos.map((d) => d.href))).toContain("/primeiros-passos");
    }
  });
});

describe("PALAVRAS_DO_HUB", () => {
  it("não repete termo", () => {
    const termos = PALAVRAS_DO_HUB.map((p) => p.termo);
    expect(new Set(termos).size).toBe(termos.length);
  });
});
