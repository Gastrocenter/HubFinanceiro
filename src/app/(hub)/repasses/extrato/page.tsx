import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, primeiro, type Busca } from "@/dominio/selecao";
import { Tela } from "@/components/tela";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { lerRepassePorProfissional } from "../dados";
import { ExtratoDoProfissional } from "../extrato-do-profissional";

export const metadata: Metadata = { title: "Extrato do repasse" };

/**
 * O extrato da clínica de um profissional no mês (issue 49), numa aba própria: `?mes=&aba=&chave=`, com a chave de
 * `chaveDoProfissional` (o cadastro, ou o nome de origem de quem não tem de-para). Abre da tabela de repasses.
 */
async function Conteudo({ busca: buscaPromessa }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_repasse");
  const busca = await buscaPromessa;
  const { mes, aba } = lerSelecao(busca, hojeEmSaoPaulo());
  const chave = primeiro(busca, "chave") ?? "";
  const linha = (await lerRepassePorProfissional(mes, aba)).find((l) => l.chave === chave);
  if (!linha || linha.titulos === 0) notFound();
  const voltar = new URLSearchParams(paraQuery(busca));
  voltar.delete("chave");

  return (
    <Tela>
      <ExtratoDoProfissional mes={mes} aba={aba} l={linha} voltar={`/repasses?${voltar}`} />
    </Tela>
  );
}

export default function ExtratoDaClinica({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={0} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
