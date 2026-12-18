import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarOff, Minus } from "lucide-react";
import { cn } from "cn";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { levarSelecao, ROTULO_DA_ABA, somarMeses, type Selecao } from "@/dominio/selecao";
import {
  CHAVES_DOS_INDICADORES,
  INDICADORES,
  tomDaComparacao,
  type ChaveDoIndicador,
  type Comparacao,
  type Polaridade,
} from "@/painel/indicador-em-foco";
import { avisoDoMes } from "@/components/linha-de-variacao";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { lerIndicadoresDoMes, mesCorrente } from "./dados";
import { GraficoDoIndicador, type PontoDoIndicador } from "./grafico-do-indicador";

/** Quantos meses a tendência mostra, terminando no mês escolhido. */
const MESES_DA_TENDENCIA = 6;

export function IndicadorCarregando() {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <Skeleton className="h-[30rem] rounded-[20px]" />
      <Skeleton className="h-[30rem] rounded-[20px]" />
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
 * Indicador em foco (issue 54): os oito indicadores numa lista, com valor e variação, e o escolhido em detalhe ao lado —
 * número, comparação, tendência dos últimos meses, como a conta é feita e o link para a tela dona. A escolha fica no
 * endereço (`?indicador=`), então o link compartilhado abre no mesmo indicador.
 */
export async function IndicadorEmFoco({ selecao, query, escolhido }: { selecao: Selecao; query: string; escolhido: ChaveDoIndicador }) {
  const meses = Array.from({ length: MESES_DA_TENDENCIA }, (_, n) => somarMeses(selecao.mes, n - MESES_DA_TENDENCIA + 1));
  const [atual, anterior, ...tendencia] = await Promise.all([
    lerIndicadoresDoMes(selecao.mes, selecao.aba),
    lerIndicadoresDoMes(selecao.comparar, selecao.aba),
    ...meses.map((m) => lerIndicadoresDoMes(m, selecao.aba)),
  ]);

  if (atual.procedimentos === 0) {
    return (
      <Empty className="mt-4 rounded-[20px] bg-card">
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
  const pontos: PontoDoIndicador[] = tendencia.map((i, n) => {
    const l = indicador.ler(i);
    // Mês sem produção não tem indicador: buraco na linha, não zero.
    const semDado = i.procedimentos === 0;
    return { mes: meses[n], rotulo: rotuloDoMes(meses[n]), numero: semDado ? null : l.numero, valor: semDado ? "—" : l.valor, escolhido: meses[n] === selecao.mes };
  });

  return (
    <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <nav aria-label="Escolher o indicador" className="rounded-[20px] bg-card p-2">
        <ul className="flex flex-col">
          {CHAVES_DOS_INDICADORES.map((chave) => {
            const ind = INDICADORES[chave];
            const ativo = chave === escolhido;
            return (
              <li key={chave}>
                <Link
                  href={comIndicador(query, chave)}
                  scroll={false}
                  aria-current={ativo ? "true" : undefined}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    ativo ? "bg-sidebar text-sidebar-foreground" : "hover:bg-muted",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{ind.rotulo}</span>
                    <Variacao
                      c={ind.comparar(atual, anterior)}
                      polaridade={ind.polaridade}
                      className={ativo ? "text-sidebar-foreground/80" : undefined}
                    />
                  </span>
                  <span className="shrink-0 font-heading text-sm font-semibold tabular-nums">{ind.ler(atual).valor}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <article aria-labelledby="indicador-escolhido" className="flex min-w-0 flex-col gap-4 rounded-[20px] bg-card p-4 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id="indicador-escolhido" className="text-base font-medium text-muted-foreground">
              {indicador.rotulo} · {rotuloDoMes(selecao.mes)}
            </h3>
            <p className="mt-1 font-heading text-4xl font-semibold tracking-tight tabular-nums">{leitura.valor}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <Variacao c={comparacao} polaridade={indicador.polaridade} contra={contra} className="text-sm" />
              {aviso && comparacao && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{aviso}</span>}
            </p>
          </div>
          <Link
            href={levarSelecao(indicador.dona.caminho, query)}
            className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
          >
            {indicador.dona.rotulo}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        <p className="text-sm text-muted-foreground">{leitura.detalhe}</p>

        <section aria-label={`Tendência dos últimos ${MESES_DA_TENDENCIA} meses`}>
          <GraficoDoIndicador pontos={pontos} unidade={indicador.unidade} rotulo={indicador.rotulo} />
          <table className="sr-only">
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
        </section>

        <div className="rounded-2xl bg-muted/50 p-4">
          <h4 className="text-sm font-medium">Como calculamos</h4>
          <p className="mt-1 text-sm text-muted-foreground">{indicador.premissa}</p>
        </div>
      </article>
    </div>
  );
}
