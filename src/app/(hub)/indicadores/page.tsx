import { Suspense } from "react";
import { PREMISSAS } from "@/dominio/indicadores-financeiros";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, type Busca } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { IndicadoresCarregando, IndicadoresDoMes } from "./indicadores-do-mes";

export const metadata = { title: "Indicadores · Hub Financeiro" };

/** O dashboard usa receita, repasse e contas: sem as três telas, os indicadores não fecham. */
async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_contas");
  await exigirAcesso("ver_receita");
  await exigirAcesso("ver_repasse");

  const hoje = hojeEmSaoPaulo();
  const selecao = lerSelecao(await busca, hoje);

  return (
    <>
      <div className="mt-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Indicadores de {rotuloDoMes(selecao.mes)}</h2>
          <ControleDePeriodo hoje={hoje} />
        </div>
        <AbasDeUnidade hoje={hoje} />
        <p className="text-sm text-muted-foreground">
          Comparação contra {rotuloDoMes(selecao.comparar)}. O faturamento é de competência; a margem de contribuição,
          o ponto de equilíbrio e as contas pagas, de caixa. O mês em andamento aparece como parcial.
        </p>
      </div>

      <Suspense fallback={<IndicadoresCarregando />}>
        <IndicadoresDoMes selecao={selecao} />
      </Suspense>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle className="text-lg">Como calculamos</CardTitle>
          <CardDescription>
            Cada número tem uma premissa. Elas ficam aqui, e não escondidas no código, para quem lê poder discordar da
            conta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            {PREMISSAS.map((p) => (
              <div key={p.rotulo} className="rounded-lg bg-muted/50 p-3">
                <dt className="text-sm font-medium text-foreground">{p.rotulo}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{p.texto}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}

export default function Dashboard({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="mx-auto w-full max-w-6xl p-8 pt-4">
      <h1 className="text-4xl font-semibold tracking-tight">Indicadores</h1>
      <p className="mt-2 text-muted-foreground">
        Os números que explicam o mês: faturamento, margem, caixa e produção.
      </p>
      <Suspense
        fallback={
          <div className="mt-6 flex flex-col gap-3">
            <Skeleton className="h-8 w-64 rounded-lg" />
            <IndicadoresCarregando />
          </div>
        }
      >
        <Conteudo busca={searchParams} />
      </Suspense>
    </div>
  );
}
