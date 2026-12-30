import { Suspense } from "react";
import { exigirAcesso } from "@/lib/sessao";
import { lerUsuarios } from "@/admin/ler-usuarios";
import { formatarDataHora } from "@/dominio/formatar-data";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { NovoUsuario, TabelaDeUsuarios, type UsuarioNaTela } from "./tabela-de-usuarios";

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
    <Tela largura="leitura">
      <CabecalhoDaTela titulo="Usuários" descricao="Quem entra no Hub e o que cada pessoa pode abrir">
        <NovoUsuario />
      </CabecalhoDaTela>
      <TabelaDeUsuarios usuarios={usuarios} meuId={sessao.usuarioId} />
    </Tela>
  );
}

export default function Usuarios() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} largura="max-w-5xl" />}>
      <Conteudo />
    </Suspense>
  );
}
