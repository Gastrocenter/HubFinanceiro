import { Suspense } from "react";
import { exigirAcesso } from "@/lib/sessao";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { MeuNome, MinhaSenha } from "./formularios";

/** Minha conta: qualquer pessoa com acesso troca o próprio nome e a própria senha, sem depender do admin. */
async function Conteudo() {
  const sessao = await exigirAcesso("acessar_painel");
  return (
    <div className="mx-auto w-full min-w-0 max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Minha conta</h1>
      <p className="mt-1 text-sm text-muted-foreground">{sessao.email}</p>
      <div className="mt-6 flex flex-col gap-6">
        <MeuNome nome={sessao.nome} email={sessao.email} />
        <MinhaSenha email={sessao.email} />
      </div>
    </div>
  );
}

export default function MinhaConta() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} largura="max-w-xl" />}>
      <Conteudo />
    </Suspense>
  );
}
