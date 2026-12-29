import { describe, expect, it } from "vitest";
import { buscaPara, estaAtivo, itemAtivo, menuPara, trilhaDe } from "./menu";

const hrefs = (perfis: Parameters<typeof menuPara>[0]) => menuPara(perfis).flatMap((s) => s.itens.map((i) => i.href));

describe("menuPara", () => {
  it("admin vê todas as telas, usuários e auditoria inclusive", () => {
    expect(hrefs(["admin"])).toEqual(["/dashboard", "/assistente", "/contas/pagar", "/contas/receber", "/conciliacao", "/receita", "/medicos", "/convenios", "/repasses", "/dre", "/relatorios", "/conferencia", "/cadastros", "/admin/usuarios", "/admin/auditoria"]);
  });

  it("aprovador não vê cadastros nem auditoria", () => {
    expect(hrefs(["aprovador"])).toEqual(["/dashboard", "/assistente", "/contas/pagar", "/contas/receber", "/conciliacao", "/receita", "/medicos", "/convenios", "/repasses", "/dre", "/relatorios", "/conferencia"]);
  });

  it("restrito só vê o painel, e seção sem item some", () => {
    const menu = menuPara(["restrito"]);
    expect(menu.map((s) => s.titulo)).toEqual(["Início"]);
    expect(hrefs(["restrito"])).toEqual(["/dashboard"]);
  });

  it("o assistente fica em Início e o restrito não o vê (issue 43)", () => {
    expect(trilhaDe("/assistente")).toEqual([{ rotulo: "Início" }, { rotulo: "Assistente", href: "/assistente" }]);
    expect(hrefs(["aprovador"])).toContain("/assistente");
    expect(hrefs(["restrito"])).not.toContain("/assistente");
  });

  it("perfis acumulados somam as telas, sem repetir", () => {
    expect(hrefs(["aprovador", "financeiro"])).toEqual(["/dashboard", "/assistente", "/contas/pagar", "/contas/receber", "/conciliacao", "/receita", "/medicos", "/convenios", "/repasses", "/dre", "/relatorios", "/conferencia", "/cadastros"]);
  });

  it("sem perfil, nenhum item", () => {
    expect(menuPara([])).toEqual([]);
  });
});

describe("buscaPara", () => {
  const destinos = (perfis: Parameters<typeof buscaPara>[0]) => buscaPara(perfis).flatMap((g) => g.destinos.map((d) => d.href));

  it("tem as mesmas telas do menu, na mesma ordem, mais os atalhos permitidos", () => {
    const grupos = buscaPara(["admin"]);
    expect(grupos.map((g) => g.titulo)).toEqual(["Início", "Financeiro", "Clínica", "Análises", "Administração", "Atalhos"]);
    expect(grupos.slice(0, 5).flatMap((g) => g.destinos.map((d) => d.href))).toEqual(hrefs(["admin"]));
  });

  it("atalho de cadastro só aparece para quem revisa cadastros", () => {
    expect(destinos(["aprovador"])).toContain("/conferencia?estado=resolvida");
    expect(destinos(["aprovador"]).some((h) => h.startsWith("/cadastros"))).toBe(false);
  });

  it("Categorias e Preparar Omie continuam na busca, cada um com a sua permissão (issue 23)", () => {
    expect(destinos(["financeiro"])).toContain("/cadastros/categorias");
    expect(destinos(["financeiro"])).not.toContain("/cadastros/preparar-omie");
    expect(destinos(["admin"])).toContain("/cadastros/preparar-omie");
  });

  it("sem atalho permitido, não há grupo de atalhos", () => {
    expect(buscaPara(["restrito"]).map((g) => g.titulo)).toEqual(["Início"]);
  });

  it("acha o Dashboard e não acha mais Painel nem Indicadores (issue 54)", () => {
    const rotulos = buscaPara(["admin"]).flatMap((g) => g.destinos.map((d) => d.rotulo));
    expect(rotulos).toContain("Dashboard");
    expect(rotulos).not.toContain("Painel");
    expect(rotulos).not.toContain("Indicadores");
  });

  it("a fila do Omie saiu do menu; quem busca por omie acha Contas a pagar (issue 51)", () => {
    const destinos = buscaPara(["admin"]).flatMap((g) => g.destinos);
    expect(destinos.map((d) => d.href)).not.toContain("/omie");
    expect(destinos.find((d) => d.href === "/contas/pagar")?.palavras).toContain("omie");
  });

  it("toda tela tem palavras extras para a busca", () => {
    for (const d of buscaPara(["admin"]).flatMap((g) => g.destinos)) expect(d.palavras.length).toBeGreaterThan(0);
  });
});

describe("estaAtivo", () => {
  it("vale para a própria rota e as abaixo dela, não para prefixo de nome", () => {
    expect(estaAtivo("/conferencia", "/conferencia")).toBe(true);
    expect(estaAtivo("/conferencia/123", "/conferencia")).toBe(true);
    expect(estaAtivo("/conferencias", "/conferencia")).toBe(false);
    expect(estaAtivo("/dashboard", "/conferencia")).toBe(false);
  });
});

describe("itemAtivo", () => {
  it("rota abaixo de dois itens fica com o mais específico", () => {
    const hrefs = ["/cadastros", "/cadastros/categorias"];
    expect(itemAtivo("/cadastros/categorias", hrefs)).toBe("/cadastros/categorias");
    expect(itemAtivo("/cadastros", hrefs)).toBe("/cadastros");
    expect(itemAtivo("/dashboard", hrefs)).toBeUndefined();
  });
});

describe("trilhaDe", () => {
  it("as abas de Cadastros e o Preparar Omie não repetem no menu e ficam na trilha de Cadastros", () => {
    const cadastros = [{ rotulo: "Administração" }, { rotulo: "Cadastros", href: "/cadastros" }];
    for (const h of ["/cadastros/categorias", "/cadastros/fornecedores", "/cadastros/omie", "/cadastros/preparar-omie"]) {
      expect(hrefs(["admin"])).not.toContain(h);
      expect(trilhaDe(h)).toEqual(cadastros);
    }
  });

  it("Dashboard fica no topo de Início; Painel e Indicadores saíram do menu (issue 54)", () => {
    expect(trilhaDe("/dashboard")).toEqual([{ rotulo: "Início" }, { rotulo: "Dashboard", href: "/dashboard" }]);
    expect(trilhaDe("/painel")).toEqual([]);
    expect(trilhaDe("/indicadores")).toEqual([]);
  });

  it("seção e tela, só a tela com link", () => {
    expect(trilhaDe("/receita")).toEqual([{ rotulo: "Clínica" }, { rotulo: "Receita", href: "/receita" }]);
    expect(trilhaDe("/admin/auditoria")).toEqual([{ rotulo: "Administração" }, { rotulo: "Auditoria", href: "/admin/auditoria" }]);
  });

  it("subrota fica na tela de cima", () => {
    expect(trilhaDe("/conferencia/42")).toEqual([{ rotulo: "Administração" }, { rotulo: "Conferência", href: "/conferencia" }]);
  });

  it("rota fora do menu não tem trilha", () => {
    expect(trilhaDe("/sem-acesso")).toEqual([]);
  });
});
