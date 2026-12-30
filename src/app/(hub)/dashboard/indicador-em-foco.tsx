import { Suspense } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarOff, Minus, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { levarSelecao, ROTULO_DA_ABA, type Selecao } from "@/dominio/selecao";
import type { Regime } from "@/dre/dre";
import {
  CHAVES_DA_LISTA,
  FONTES_DO_INDICADOR,
  INDICADORES,
  INDICADORES_DO_TOPO,
  tomDaComparacao,
  type ChaveDoIndicador,
  type Comparacao,
  type Polaridade,
} from "@/painel/indicador-em-foco";
import { avisoDoMes } from "@/components/linha-de-variacao";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { lerIndicadoresDoMes, lerTendencia, mesCorrente, MESES_DA_TENDENCIA } from "./dados";
import { FalhaDoBloco } from "./falha-do-bloco";
import { GraficoDoIndicador, type PontoDoIndicador } from "./grafico-do-indicador";
import { linkDoDre } from "./links";

export function IndicadorCarregando() {
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <Skeleton className="h-[26rem] rounded-2xl" />
      <Skeleton className="h-[26rem] rounded-2xl" />
    </div>
  );
}

const ICONE = { alta: ArrowUpRight, queda: ArrowDownRight, igual: Minus } as const;
const PALAVRA = { alta: "Subiu", queda: "Caiu", igual: "Igual" } as const;
const COR = { bom: "text-success", ruim: "text-destructive", neutro: "text-muted-foreground" } as const;

/** A variação com seta, sinal e palavra para o leitor de tela: a cor só reforça. */
function Variacao({ c, polaridade, contra, className }: { c: Comparacao | null; polaridade: Polaridade; contra?: string; className?: string }) {
  if (!c) return <span className={cn("text-xs text-muted-foreground", className)}>sem comparação</span>;
  const Icone = ICONE[c.sentido];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium tabular-nums", className)}>
      <Icone className={cn("size-3.5 shrink-0", COR[tomDaComparacao(c, polaridade)])} aria-hidden />
      <span className="sr-only">{PALAVRA[c.sentido]}:</span>
      {c.texto}
      {contra && <span className="font-normal text-muted-foreground"> vs {contra}</span>}
    </span>
  );
}

/** O endereço atual com outro indicador: o mês, a comparação e a aba ficam. */
function comIndicador(query: string, chave: ChaveDoIndicador): string {
  const q = new URLSearchParams(query);
  q.set("indicador", chave);
  return `/dashboard?${q.toString()}`;
}

/**
 * Indicador em foco (issue 54): os indicadores gerenciais numa lista, com valor e variação, e o escolhido em detalhe ao
 * lado — número, comparação, tendência dos últimos meses, como a conta é feita e o link para a tela dona. A escolha fica
 * no endereço (`?indicador=`), então o link compartilhado abre no mesmo indicador. Faturamento e margem já são números
 * do topo (23/12/2026): o cartão abre o detalhe deles aqui, mas a lista não os repete.
 */
export async function IndicadorEmFoco({
  selecao,
  query,
  escolhido,
  regime,
}: {
  selecao: Selecao;
  query: string;
  escolhido: ChaveDoIndicador;
  regime: Regime;
}) {
  // Só o mês e o comparado: a tendência vem à parte, depois, e só com o que o indicador escolhido usa.
  const [atual, anterior] = await Promise.all([
    lerIndicadoresDoMes(selecao.mes, selecao.aba, regime),
    lerIndicadoresDoMes(selecao.comparar, selecao.aba, regime),
  ]);

  if (atual.procedimentos === 0) {
    return (
      <Empty className="rounded-[1.25rem] bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarOff />
          </EmptyMedia>
          <EmptyTitle>Sem produção em {rotuloDoMes(selecao.mes)}</EmptyTitle>
          <EmptyDescription>
            Não há procedimentos desse mês no Hub em {ROTULO_DA_ABA[selecao.aba]}. Os indicadores ficam vazios até a receita
            ser sincronizada.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const contra = rotuloDoMes(selecao.comparar);
  const aviso = avisoDoMes(selecao.mes, mesCorrente());
  const indicador = INDICADORES[escolhido];
  const leitura = indicador.ler(atual);
  const comparacao = indicador.comparar(atual, anterior);

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      {/* Abaixo de `lg`, a lista vira um seletor: o detalhe fica logo abaixo, sem rolar oito linhas. */}
      <div className="lg:hidden">
        <FiltroNoEndereco
          rotulo="Escolher o indicador"
          atual={escolhido}
          opcoes={[...(INDICADORES_DO_TOPO.includes(escolhido) ? [escolhido] : []), ...CHAVES_DA_LISTA].map((chave) => ({
            valor: chave,
            rotulo: INDICADORES[chave].rotulo,
            href: comIndicador(query, chave),
          }))}
        />
      </div>
      <nav aria-label="Escolher o indicador" className="min-w-0 rounded-[1.25rem] bg-card p-1.5 max-lg:hidden">
        <ul className="flex flex-col gap-1">
          {INDICADORES_DO_TOPO.includes(escolhido) && (
            <li>
              <span
                aria-current="true"
                className="flex items-center justify-between gap-3 rounded-xl bg-foreground px-3 py-2.5 text-background"
              >
                <span className="text-sm font-medium whitespace-nowrap">{indicador.rotulo}</span>
                <span className="text-xs opacity-75">do topo</span>
              </span>
            </li>
          )}
          {CHAVES_DA_LISTA.map((chave) => {
            const ind = INDICADORES[chave];
            const ativo = chave === escolhido;
            return (
              <li key={chave}>
                <Link
                  href={comIndicador(query, chave)}
                  scroll={false}
                  aria-current={ativo ? "true" : undefined}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    ativo ? "bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium truncate">{ind.rotulo}</span>
                    <Variacao
                      c={ind.comparar(atual, anterior)}
                      polaridade={ind.polaridade}
                      className={ativo ? "text-background/80" : undefined}
                    />
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{ind.ler(atual).valor}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <article aria-labelledby="indicador-escolhido" className="flex min-w-0 flex-col gap-4 rounded-[1.25rem] bg-card p-4 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id="indicador-escolhido" className="text-base font-medium text-muted-foreground">
              {indicador.rotulo} · {rotuloDoMes(selecao.mes)}
            </h3>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{leitura.valor}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <Variacao c={comparacao} polaridade={indicador.polaridade} contra={contra} className="text-sm" />
              {aviso && comparacao && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{aviso}</span>}
            </p>
          </div>
          <Link
            href={indicador.dona.caminho === "/dre" ? linkDoDre(query, regime) : levarSelecao(indicador.dona.caminho, query)}
            className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
          >
            {indicador.dona.rotulo}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        <p className="text-sm text-muted-foreground">{leitura.detalhe}</p>

        {indicador.aviso && (
          <p className="flex gap-2 rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {indicador.aviso}
          </p>
        )}

        <FalhaDoBloco titulo="a tendência">
          <Suspense fallback={<Skeleton className="h-56 rounded-xl" />}>
            <Tendencia selecao={selecao} escolhido={escolhido} regime={regime} />
          </Suspense>
        </FalhaDoBloco>

        <div className="rounded-xl bg-muted/60 p-4">
          <h4 className="text-sm font-medium">Como calculamos</h4>
          <p className="mt-1 text-sm text-muted-foreground">{indicador.premissa}</p>
          {FONTES_DO_INDICADOR[escolhido].includes("dre") && (
            <p className="mt-2 text-sm text-muted-foreground">
              {regime === "competencia"
                ? "Pelo DRE por competência: a produção e o repasse médico no mês do atendimento, as outras contas no mês da inclusão."
                : "Pelo DRE de caixa: cada conta no mês em que foi paga ou recebida."}
            </p>
          )}
        </div>
      </article>
    </div>
  );
}

/**
 * A tendência do indicador escolhido nos últimos meses. Carrega depois do resto do bloco e lê só as fontes dele
 * (`lerTendencia`): se demorar ou falhar, a lista e o número do mês já estão na tela.
 */
async function Tendencia({ selecao, escolhido, regime }: { selecao: Selecao; escolhido: ChaveDoIndicador; regime: Regime }) {
  const indicador = INDICADORES[escolhido];
  const tendencia = await lerTendencia(selecao.mes, selecao.aba, escolhido, regime);
  const pontos: PontoDoIndicador[] = tendencia.map(({ mes, indicadores }) => {
    const l = indicador.ler(indicadores);
    // Mês sem produção não tem indicador: buraco na linha, não zero.
    const semDado = indicadores.procedimentos === 0;
    return { mes, rotulo: rotuloDoMes(mes), numero: semDado ? null : l.numero, valor: semDado ? "—" : l.valor, escolhido: mes === selecao.mes };
  });

  return (
    <section className="relative" aria-label={`Tendência dos últimos ${MESES_DA_TENDENCIA} meses`}>
      <GraficoDoIndicador pontos={pontos} unidade={indicador.unidade} rotulo={indicador.rotulo} />
      {/* O `sr-only` direto na tabela deixa a legenda à vista: ela não respeita a largura da tabela. */}
      <div className="sr-only">
        {/* eslint-disable-next-line no-restricted-syntax -- só para leitor de tela: não tem aparência */}
        <table>
          <caption>
            {indicador.rotulo} nos últimos {MESES_DA_TENDENCIA} meses
          </caption>
          <tbody>
            {pontos.map((p) => (
              <tr key={p.mes}>
                <th scope="row">{p.rotulo}</th>
                <td>{p.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
