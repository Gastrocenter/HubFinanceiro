import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Gauge } from "lucide-react";
import { menuPara } from "@/dominio/menu";
import { temPermissao } from "@/dominio/permissoes";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Busca } from "@/dominio/selecao";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { ResultadoCarregando, ResultadoDoMes } from "./resultado-do-mes";
import { EntradasESaidas } from "./entradas-e-saidas";
import { ParaOndeVai } from "./para-onde-vai";
import { Cascata } from "./cascata";
import { QuadroCarregando, QuadroDeAcoes, type PodeVer } from "./quadro-de-acoes";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GraficoCarregando, GraficoDeReceita } from "./grafico-de-receita";
import {
  IndicadorCarregando,
  IndicadorDePendencias,
  IndicadorDeRepasse,
  IndicadorDeSincronizacoes,
} from "./indicadores";

/** O que cada tela responde, para o atalho do painel. */
const DESCRICOES: Record<string, string> = {
  "/receita": "Procedimentos do ProDoctor por competência, bruto, glosa e líquido.",
  "/repasses": "Quanto cada profissional recebe no mês.",
  "/contas/pagar": "Despesas por categoria, com filtro por dia, unidade e situação.",
  "/contas/receber": "Receitas por categoria, com filtro por dia, unidade e situação.",
  "/conferencia": "Pendências, sincronizações e integridade das exportações.",
  "/cadastros": "Profissionais, convênios e de-para vindos do ProDoctor.",
  "/admin/auditoria": "Quem fez o quê no Hub.",
};

/** Cada indicador carrega sozinho: um número lento não segura os outros. */
function ComCarregamento({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<IndicadorCarregando />}>{children}</Suspense>;
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("acessar_painel");
  const pode = (acao: Parameters<typeof temPermissao>[1]) => temPermissao(sessao.perfis, acao);
  const atalhos = menuPara(sessao.perfis).flatMap((s) => s.itens).filter((i) => i.href !== "/painel");

  // Só aparece o número de quem pode abrir a tela dele; a própria tela confere o acesso de novo.
  const indicadores = [
    pode("ver_repasse") && <ComCarregamento key="repasse"><IndicadorDeRepasse busca={busca} /></ComCarregamento>,
    pode("ver_conferencia") && <ComCarregamento key="pendencias"><IndicadorDePendencias /></ComCarregamento>,
    pode("ver_conferencia") && <ComCarregamento key="sincronizacoes"><IndicadorDeSincronizacoes /></ComCarregamento>,
  ].filter(Boolean);

  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const podeVer: PodeVer = {
    contas: pode("ver_contas"),
    repasse: pode("ver_repasse"),
    conferencia: pode("ver_conferencia"),
    categorias: pode("revisar_cadastros"),
  };

  return (
    <>
      {/* Dashboard executivo (issue nova): os KPIs do mês, com a fonte e a premissa de cada número. */}
      {pode("ver_contas") && pode("ver_receita") && pode("ver_repasse") && (
        <div className="mt-6">
          <Button asChild variant="outline">
            <Link href="/painel/dashboard">
              <Gauge aria-hidden />
              Abrir dashboard de indicadores
            </Link>
          </Button>
        </div>
      )}
      {/* "Como estamos" (issue 16): o resultado do mês e da aba escolhidos. Só quem vê as contas. */}
      {pode("ver_contas") && (
        <section aria-labelledby="resultado-do-mes" className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="resultado-do-mes" className="text-lg font-semibold">
              Resultado de {rotuloDoMes(selecao.mes)}
            </h2>
            <ControleDePeriodo hoje={hoje} />
          </div>
          <AbasDeUnidade hoje={hoje} className="mt-3" />
          <Suspense fallback={<ResultadoCarregando />}>
            <ResultadoDoMes selecao={selecao} />
          </Suspense>
          {/* Issues 17 e 18: de onde vem e para onde vai, com as mesmas exclusões do resultado. */}
          <div className="mt-6 grid gap-4 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
                <EntradasESaidas selecao={selecao} hoje={hoje} />
              </Suspense>
            </div>
            <div className="lg:col-span-2">
              <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
                <ParaOndeVai selecao={selecao} hoje={hoje} />
              </Suspense>
            </div>
          </div>
          <div className="mt-4">
            <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
              <Cascata selecao={selecao} hoje={hoje} />
            </Suspense>
          </div>
        </section>
      )}

      {indicadores.length > 0 && (
        <section aria-label="Indicadores" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {indicadores}
        </section>
      )}

      {/* Issue 20: a produção por competência fecha a primeira camada; mede produção, não dinheiro. */}
      {pode("ver_receita") && !pode("ver_contas") && (
        // Sem o resultado em cima, o mês e a aba do gráfico de receita ficam aqui.
        <div className="mt-8 flex flex-col gap-3">
          <ControleDePeriodo hoje={hoje} />
          <AbasDeUnidade hoje={hoje} />
        </div>
      )}
      {pode("ver_receita") && (
        <Suspense fallback={<GraficoCarregando />}>
          <GraficoDeReceita selecao={selecao} hoje={hoje} query={paraQuery(endereco)} />
        </Suspense>
      )}

      {/* "O que fazer hoje" (issue 19): cada cartão só para quem abre a tela dele. */}
      {(podeVer.contas || podeVer.repasse || podeVer.conferencia || podeVer.categorias) && (
        <section aria-labelledby="o-que-fazer-hoje" className="mt-10">
          <h2 id="o-que-fazer-hoje" className="text-lg font-semibold">O que fazer hoje</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Os cartões mudam de coluna sozinhos, pela data e pela situação no ProDoctor. Contas da aba escolhida.
          </p>
          <Suspense fallback={<QuadroCarregando />}>
            <QuadroDeAcoes aba={selecao.aba} hoje={hoje} pode={podeVer} />
          </Suspense>
        </section>
      )}

      {atalhos.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">Seu perfil ainda não tem telas do financeiro.</p>
      ) : (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Telas</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {atalhos.map((a) => (
              <Link key={a.href} href={a.href} className="group rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <Card className="h-full transition-colors group-hover:bg-accent">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {a.rotulo}
                      <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </CardTitle>
                    <CardDescription>{DESCRICOES[a.href]}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function Painel({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="mx-auto w-full max-w-6xl p-8 pt-4">
      <h1 className="text-4xl font-semibold tracking-tight">Painel</h1>
      <p className="mt-2 text-muted-foreground">Como está o financeiro hoje.</p>
      <Suspense
        fallback={
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="min-h-36 rounded-3xl" />
            ))}
          </div>
        }
      >
        <Conteudo busca={searchParams} />
      </Suspense>
    </div>
  );
}
