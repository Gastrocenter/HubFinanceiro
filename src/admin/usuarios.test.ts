import { describe, expect, it } from "vitest";
import type { Perfil } from "@/dominio/permissoes";
import {
  bloqueioDeUltimoAdmin,
  estadoDoUsuario,
  mensagemDaTrocaDePerfis,
  montarUsuarios,
  validarNovoUsuario,
  type UsuarioComPerfis,
} from "./usuarios";

const usuario = (usuarioId: string, perfis: Perfil[]): UsuarioComPerfis => ({ usuarioId, email: `${usuarioId}@x.com`, perfis });

describe("estadoDoUsuario", () => {
  it("sem nenhuma linha, o usuário existe e não tem acesso", () => {
    expect(estadoDoUsuario([])).toBe("sem-perfil");
  });

  it("com perfil desligado, está desativado", () => {
    expect(estadoDoUsuario([{ perfil: "financeiro", ativo: false }])).toBe("desativado");
  });

  it("basta um perfil ligado para estar ativo", () => {
    expect(estadoDoUsuario([{ perfil: "financeiro", ativo: false }, { perfil: "aprovador", ativo: true }])).toBe("ativo");
  });
});

describe("validarNovoUsuario", () => {
  it("aceita convite com um perfil e limpa espaços do e-mail", () => {
    expect(validarNovoUsuario({ email: "  Raissa@Clinica.com ", modo: "convite", perfis: ["aprovador"] })).toEqual({
      ok: true,
      email: "raissa@clinica.com",
      modo: "convite",
      perfis: ["aprovador"],
    });
  });

  it("convite não leva senha, mesmo que ela venha no formulário", () => {
    const r = validarNovoUsuario({ email: "a@b.com", modo: "convite", senha: "segredo123", perfis: ["admin"] });
    expect(r.ok && r.senha).toBeUndefined();
  });

  it("senha com menos de 8 caracteres não passa", () => {
    expect(validarNovoUsuario({ email: "a@b.com", modo: "senha", senha: "curta", perfis: ["admin"] })).toEqual({
      ok: false,
      erro: "A senha precisa de pelo menos 8 caracteres.",
    });
  });

  it("e-mail sem arroba não passa", () => {
    expect(validarNovoUsuario({ email: "raissa.clinica.com", modo: "convite", perfis: ["admin"] })).toEqual({
      ok: false,
      erro: "Escreva um e-mail válido.",
    });
  });

  it("aceita convite sem perfil: a pessoa entra e cai em /sem-acesso até receber um", () => {
    expect(validarNovoUsuario({ email: "a@b.com", modo: "convite", perfis: [] })).toEqual({
      ok: true,
      email: "a@b.com",
      modo: "convite",
      perfis: [],
    });
  });

  it("descarta perfil repetido e perfil que não existe", () => {
    const r = validarNovoUsuario({ email: "a@b.com", modo: "convite", perfis: ["admin", "admin", "gerente"] });
    expect(r.ok && r.perfis).toEqual(["admin"]);
  });

  it("modo desconhecido não passa", () => {
    expect(validarNovoUsuario({ email: "a@b.com", modo: "telepatia", perfis: ["admin"] })).toEqual({
      ok: false,
      erro: "Escolha entre convite e senha.",
    });
  });
});

describe("bloqueioDeUltimoAdmin", () => {
  it("tirar o admin do único admin ativo é bloqueado", () => {
    const usuarios = [usuario("a", ["admin"]), usuario("b", ["financeiro"])];
    expect(bloqueioDeUltimoAdmin(usuarios, "a", ["financeiro"])).toBe(
      "Este é o último administrador ativo. Dê o perfil de administrador a outra pessoa antes de tirar o seu.",
    );
  });

  it("com outro admin ativo, pode trocar o próprio perfil", () => {
    expect(bloqueioDeUltimoAdmin([usuario("a", ["admin"]), usuario("b", ["admin"])], "a", ["financeiro"])).toBeNull();
  });

  it("o próprio alvo administrador continua administrador: nada a bloquear", () => {
    expect(bloqueioDeUltimoAdmin([usuario("a", ["admin"])], "a", ["admin", "financeiro"])).toBeNull();
  });

  it("alvo que não é admin não é afetado pela regra", () => {
    expect(bloqueioDeUltimoAdmin([usuario("a", ["admin"]), usuario("b", ["financeiro"])], "b", [])).toBeNull();
  });

  it("quem tem admin desligado não conta como administrador ativo", () => {
    const usuarios = [usuario("a", ["admin"]), { ...usuario("b", ["admin"]), perfis: [] as Perfil[] }];
    expect(bloqueioDeUltimoAdmin(usuarios, "a", [])).not.toBeNull();
  });
});

describe("montarUsuarios", () => {
  const acesso = new Date("2026-11-30T12:00:00Z");

  it("junta o login (Auth) com os perfis, em ordem de e-mail", () => {
    const lista = montarUsuarios(
      [
        { id: "b", email: "raissa@clinica.com", ultimoAcesso: acesso },
        { id: "a", email: "Ana@Clinica.com", ultimoAcesso: null },
      ],
      [
        { usuario_id: "a", perfil: "admin", ativo: true },
        { usuario_id: "b", perfil: "aprovador", ativo: true },
        { usuario_id: "b", perfil: "restrito", ativo: false },
      ],
    );

    expect(lista).toEqual([
      { usuarioId: "a", email: "ana@clinica.com", perfis: ["admin"], estado: "ativo", ultimoAcesso: null },
      { usuarioId: "b", email: "raissa@clinica.com", perfis: ["aprovador"], estado: "ativo", ultimoAcesso: acesso },
    ]);
  });

  it("quem tem login e nenhuma linha de perfil aparece como sem-perfil", () => {
    const [u] = montarUsuarios([{ id: "x", email: "novo@clinica.com", ultimoAcesso: null }], []);
    expect(u.estado).toBe("sem-perfil");
    expect(u.perfis).toEqual([]);
  });

  it("perfil desligado vira desativado, e não some da lista", () => {
    const [u] = montarUsuarios(
      [{ id: "x", email: "saiu@clinica.com", ultimoAcesso: null }],
      [{ usuario_id: "x", perfil: "financeiro", ativo: false }],
    );
    expect(u.estado).toBe("desativado");
  });

  it("perfil de usuário que não existe mais no Auth não aparece", () => {
    const lista = montarUsuarios([], [{ usuario_id: "fantasma", perfil: "admin", ativo: true }]);
    expect(lista).toEqual([]);
  });
});

describe("mensagemDaTrocaDePerfis", () => {
  it("diz o que entrou e o que saiu", () => {
    expect(mensagemDaTrocaDePerfis(["admin"], ["admin", "financeiro"], "raissa@clinica.com")).toBe(
      "Perfis de raissa@clinica.com: + Financeiro.",
    );
  });

  it("desativar é dito com todas as letras", () => {
    expect(mensagemDaTrocaDePerfis(["financeiro"], [], "raissa@clinica.com")).toBe(
      "raissa@clinica.com ficou sem acesso ao Hub.",
    );
  });

  it("voltar a ter perfil é reativar", () => {
    expect(mensagemDaTrocaDePerfis([], ["aprovador"], "raissa@clinica.com")).toBe(
      "raissa@clinica.com voltou a ter acesso: Aprovador.",
    );
  });

  it("nada mudou", () => {
    expect(mensagemDaTrocaDePerfis(["admin"], ["admin"], "raissa@clinica.com")).toBe("Os perfis já eram esses.");
  });
});
