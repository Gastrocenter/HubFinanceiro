import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, primeiro, type Busca } from "@/dominio/selecao";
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
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <Link href={`/repasses?${voltar}`} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
        ← Repasse médico
      </Link>
      <ExtratoDoProfissional mes={mes} aba={aba} l={linha} />
    </div>
  );
}

export default function ExtratoDaClinica({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={0} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
