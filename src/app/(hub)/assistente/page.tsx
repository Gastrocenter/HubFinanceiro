import { Suspense } from "react";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { exigirAcesso } from "@/lib/sessao";
import { TelaDoAssistente } from "./tela-do-assistente";

export const metadata = { title: "Assistente · Hub Financeiro" };

/** O acesso é desta página (issue 43): o menu esconder o item é conforto, não controle. */
async function Conteudo() {
  const sessao = await exigirAcesso("usar_assistente");
  return <TelaDoAssistente nome={sessao.nome} />;
}

export default function AssistentePage() {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-3xl" filtros={false} tabelas={0} />}>
      <Conteudo />
    </Suspense>
  );
}
