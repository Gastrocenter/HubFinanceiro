import { describe, expect, it } from "vitest";
import type { Perfil } from "@/dominio/permissoes";
import {
  bloqueioDeExclusao,
  bloqueioDeUltimoAdmin,
  estadoDoUsuario,
  mensagemDaTrocaDePerfis,
  limparNome,
  montarUsuarios,
  nomeDoLogin,
  nomeDoUsuario,
  validarNovoUsuario,
  type UsuarioComPerfis,
} from "./usuarios";

const usuario = (usuarioId: string, perfis: Perfil[]): UsuarioComPerfis => ({ usuarioId, nome: null, email: `${usuarioId}@x.com`, perfis });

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
    expect(validarNovoUsuario({ nome: "Raíssa Souza", email: "  Raissa@Clinica.com ", modo: "convite", perfis: ["aprovador"] })).toEqual({
      ok: true,
      nome: "Raíssa Souza",
      email: "raissa@clinica.com",
      modo: "convite",
      perfis: ["aprovador"],
    });
  });

  it("convite não leva senha, mesmo que ela venha no formulário", () => {
    const r = validarNovoUsuario({ nome: "Raíssa Souza", email: "a@b.com", modo: "convite", senha: "segredo123", perfis: ["admin"] });
    expect(r.ok && r.senha).toBeUndefined();
  });

  it("senha com menos de 8 caracteres não passa", () => {
    expect(validarNovoUsuario({ nome: "Raíssa Souza", email: "a@b.com", modo: "senha", senha: "curta", perfis: ["admin"] })).toEqual({
      ok: false,
      erro: "A senha precisa de pelo menos 8 caracteres.",
    });
  });

  it("e-mail sem arroba não passa", () => {
    expect(validarNovoUsuario({ nome: "Raíssa Souza", email: "raissa.clinica.com", modo: "convite", perfis: ["admin"] })).toEqual({
      ok: false,
      erro: "Escreva um e-mail válido.",
    });
  });

  it("aceita convite sem perfil: a pessoa entra e cai em /sem-acesso até receber um", () => {
    expect(validarNovoUsuario({ nome: "Raíssa Souza", email: "a@b.com", modo: "convite", perfis: [] })).toEqual({
      ok: true,
      nome: "Raíssa Souza",
      email: "a@b.com",
      modo: "convite",
      perfis: [],
    });
  });

  it("descarta perfil repetido e perfil que não existe", () => {
    const r = validarNovoUsuario({ nome: "Raíssa Souza", email: "a@b.com", modo: "convite", perfis: ["admin", "admin", "gerente"] });
    expect(r.ok && r.perfis).toEqual(["admin"]);
  });

  it("sem nome não passa, e o nome perde os espaços sobrando", () => {
    expect(validarNovoUsuario({ nome: "  ", email: "a@b.com", modo: "convite", perfis: [] })).toEqual({
      ok: false,
      erro: "Escreva o nome da pessoa (de 2 a 80 letras).",
    });
    const r = validarNovoUsuario({ nome: "  Raíssa   Souza ", email: "a@b.com", modo: "convite", perfis: [] });
    expect(r.ok && r.nome).toBe("Raíssa Souza");
  });

  it("modo desconhecido não passa", () => {
    expect(validarNovoUsuario({ nome: "Raíssa Souza", email: "a@b.com", modo: "telepatia", perfis: ["admin"] })).toEqual({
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

  it("junta o login (Auth) com os perfis, em ordem do nome (o e-mail vale para quem não tem nome)", () => {
    const lista = montarUsuarios(
      [
        { id: "b", nome: "Raíssa", email: "raissa@clinica.com", ultimoAcesso: acesso },
        { id: "a", nome: null, email: "Ana@Clinica.com", ultimoAcesso: null },
      ],
      [
        { usuario_id: "a", perfil: "admin", ativo: true },
        { usuario_id: "b", perfil: "aprovador", ativo: true },
        { usuario_id: "b", perfil: "restrito", ativo: false },
      ],
    );

    expect(lista).toEqual([
      { usuarioId: "a", nome: null, email: "ana@clinica.com", perfis: ["admin"], estado: "ativo", ultimoAcesso: null },
      { usuarioId: "b", nome: "Raíssa", email: "raissa@clinica.com", perfis: ["aprovador"], estado: "ativo", ultimoAcesso: acesso },
    ]);
  });

  it("quem tem login e nenhuma linha de perfil aparece como sem-perfil", () => {
    const [u] = montarUsuarios([{ id: "x", nome: null, email: "novo@clinica.com", ultimoAcesso: null }], []);
    expect(u.estado).toBe("sem-perfil");
    expect(u.perfis).toEqual([]);
  });

  it("perfil desligado vira desativado, e não some da lista", () => {
    const [u] = montarUsuarios(
      [{ id: "x", nome: null, email: "saiu@clinica.com", ultimoAcesso: null }],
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

describe("nome do usuário", () => {
  it("o Hub chama pelo nome; sem nome, pelo e-mail", () => {
    expect(nomeDoUsuario({ nome: "Sabrina", email: "s@x.com" })).toBe("Sabrina");
    expect(nomeDoUsuario({ nome: null, email: "s@x.com" })).toBe("s@x.com");
  });

  it("nome curto, longo ou que não é texto não serve", () => {
    expect(limparNome("A")).toBeNull();
    expect(limparNome("x".repeat(81))).toBeNull();
    expect(nomeDoLogin({ nome: 42 })).toBeNull();
    expect(nomeDoLogin(undefined)).toBeNull();
    expect(nomeDoLogin({ nome: " Sabrina  Lima " })).toBe("Sabrina Lima");
  });
});

describe("bloqueioDeExclusao", () => {
  it("ninguém exclui a si mesmo", () => {
    expect(bloqueioDeExclusao([usuario("a", ["admin"]), usuario("b", ["admin"])], "a", "a")).toBe(
      "Você não pode excluir o seu próprio usuário. Peça a outro administrador.",
    );
  });

  it("o último administrador ativo não pode ser excluído", () => {
    expect(bloqueioDeExclusao([usuario("a", ["admin"]), usuario("b", ["financeiro"])], "a", "b")).not.toBeNull();
  });

  it("outro usuário qualquer pode", () => {
    expect(bloqueioDeExclusao([usuario("a", ["admin"]), usuario("b", ["financeiro"])], "b", "a")).toBeNull();
    expect(bloqueioDeExclusao([usuario("a", ["admin"]), usuario("b", ["admin"])], "b", "a")).toBeNull();
  });
});
