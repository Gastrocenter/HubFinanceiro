import { Suspense } from "react";
import { exigirAcesso } from "@/lib/sessao";
import { lerUsuarios } from "@/admin/ler-usuarios";
import { formatarDataHora } from "@/dominio/formatar-data";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { TabelaDeUsuarios, type UsuarioNaTela } from "./tabela-de-usuarios";

async function Conteudo() {
  const sessao = await exigirAcesso("gerenciar_usuarios");
  const usuarios: UsuarioNaTela[] = (await lerUsuarios()).map((u) => ({
    usuarioId: u.usuarioId,
    nome: u.nome,
    email: u.email,
    perfis: u.perfis,
    estado: u.estado,
    ultimoAcesso: u.ultimoAcesso === null ? null : formatarDataHora(u.ultimoAcesso),
  }));

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl p-8">
      <h1 className="text-2xl font-semibold">Usuários do Hub</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Quem entra no Hub e o que cada um pode abrir. Tirar todos os perfis tira o acesso na hora, e toda mudança fica na
        auditoria.
      </p>
      <TabelaDeUsuarios usuarios={usuarios} meuId={sessao.usuarioId} />
    </div>
  );
}

export default function Usuarios() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} largura="max-w-5xl" />}>
      <Conteudo />
    </Suspense>
  );
}
