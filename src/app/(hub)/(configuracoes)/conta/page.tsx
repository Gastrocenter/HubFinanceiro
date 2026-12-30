import { Suspense } from "react";
import { exigirAcesso } from "@/lib/sessao";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { MeuNome, MinhaSenha } from "./formularios";

/** Minha conta: qualquer pessoa com acesso troca o próprio nome e a própria senha, sem depender do admin. */
async function Conteudo() {
  const sessao = await exigirAcesso("acessar_painel");
  return (
    <Tela largura="formulario">
      <CabecalhoDaTela titulo="Minha conta" descricao={`Você entra no Hub com ${sessao.email}.`} />
      <MeuNome nome={sessao.nome} />
      <MinhaSenha email={sessao.email} />
    </Tela>
  );
}

export default function MinhaConta() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} largura="max-w-2xl" />}>
      <Conteudo />
    </Suspense>
  );
}
