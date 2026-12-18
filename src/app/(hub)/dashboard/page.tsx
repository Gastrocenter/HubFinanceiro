import { Suspense } from "react";
import Link from "next/link";
import { temPermissao } from "@/dominio/permissoes";
import { PREMISSAS } from "@/dominio/indicadores-financeiros";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, levarSelecao, lerSelecao, paraQuery, type Busca } from "@/dominio/selecao";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { saudacao } from "@/painel/dashboard";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { Skeleton } from "@/components/ui/skeleton";
import { IndicadoresCarregando, IndicadoresDoMes } from "./indicadores-do-mes";
import { ResultadoCarregando, ResultadoDoMes } from "./resultado-do-mes";
import { NumerosCarregando, NumerosDoMes } from "./numeros-do-mes";
import { UnidadesDoMes } from "./unidades-do-mes";
import { EntradasESaidas } from "./entradas-e-saidas";
import { ParaOndeVai } from "./para-onde-vai";
import { FaixaCarregando, FaixaDeAtencao, type PodeVer } from "./faixa-de-atencao";

export const metadata = { title: "Dashboard · Hub Financeiro" };

/** A hora de agora em São Paulo (0–23), para a saudação. */
function horaEmSaoPaulo(): number {
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date());
  return Number(hora);
}

/** Cada caixa carrega sozinha: uma leitura lenta não segura as outras. */
function Caixa({ children, altura = "h-80" }: { children: React.ReactNode; altura?: string }) {
  return <Suspense fallback={<Skeleton className={`${altura} rounded-[20px]`} />}>{children}</Suspense>;
}

function Titulo({ id, children, link }: { id: string; children: React.ReactNode; link?: { href: string; rotulo: string } }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="font-heading text-xl font-medium">
        {children}
      </h2>
      {link && (
        <Link href={link.href} className="text-sm font-medium underline-offset-4 hover:underline">
          {link.rotulo}
        </Link>
      )}
    </div>
  );
}

/**
 * O Dashboard (issue 54): o Painel e os Indicadores numa tela só, que analisa e não executa. Em cinco camadas: o período
 * e a aba; a faixa do que precisa de atenção; os cinco números; a análise (resultado, produção e despesas); e os
 * indicadores com "Como calculamos". Cada bloco só aparece para quem abre a tela dona dele, e leva para ela já filtrada.
 */
async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("acessar_painel");
  const pode = (acao: Parameters<typeof temPermissao>[1]) => temPermissao(sessao.perfis, acao);

  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  const podeVer: PodeVer = {
    contas: pode("ver_contas"),
    repasse: pode("ver_repasse"),
    conferencia: pode("ver_conferencia"),
    categorias: pode("revisar_cadastros"),
  };
  const receita = pode("ver_receita");
  const temNumeros = podeVer.contas || receita || podeVer.repasse;
  const temAtencao = podeVer.contas || podeVer.repasse || podeVer.conferencia || podeVer.categorias;
  const temIndicadores = podeVer.contas && receita && podeVer.repasse;
  const mes = rotuloDoMes(selecao.mes);

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.7rem] leading-tight font-medium md:text-[2.125rem]">Dashboard</h1>
          <p className="mt-0.5 text-muted-foreground">{saudacao(horaEmSaoPaulo())}. Veja como está o financeiro da clínica.</p>
        </div>
        {temNumeros && <ControleDePeriodo hoje={hoje} />}
      </header>

      {!temNumeros && !temAtencao ? (
        <p className="mt-6 text-sm text-muted-foreground">Seu perfil ainda não tem telas do financeiro.</p>
      ) : (
        <>
          {temNumeros && <AbasDeUnidade hoje={hoje} className="mt-4" />}

          {temAtencao && (
            <div className="mt-4">
              <Suspense fallback={<FaixaCarregando />}>
                <FaixaDeAtencao aba={selecao.aba} hoje={hoje} pode={podeVer} />
              </Suspense>
            </div>
          )}

          {(podeVer.contas || receita) && (
            <section aria-label={`Números de ${mes}`} className="mt-4">
              <Suspense fallback={<NumerosCarregando />}>
                <NumerosDoMes selecao={selecao} query={query} hoje={hoje} pode={{ receita, contas: podeVer.contas, indicadores: temIndicadores }} />
              </Suspense>
            </section>
          )}

          {podeVer.contas && (
            <section aria-labelledby="resultado-do-mes" className="mt-10 flex flex-col gap-4">
              <Titulo id="resultado-do-mes" link={{ href: levarSelecao("/dre", query), rotulo: "Abrir o DRE" }}>
                Resultado de {mes}
              </Titulo>
              <Suspense fallback={<ResultadoCarregando />}>
                <ResultadoDoMes selecao={selecao} />
              </Suspense>
              <Caixa>
                <EntradasESaidas selecao={selecao} hoje={hoje} />
              </Caixa>
            </section>
          )}

          <div className="mt-10 grid items-start gap-x-4 gap-y-10 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            {temNumeros && (
              <section aria-labelledby="producao-do-mes" className="flex min-w-0 flex-col gap-4">
                <Titulo id="producao-do-mes" link={receita ? { href: levarSelecao("/receita", query), rotulo: "Ver a receita" } : undefined}>
                  Produção
                </Titulo>
                <Caixa altura="h-44">
                  <UnidadesDoMes selecao={selecao} colunas={{ receita, repasse: podeVer.repasse, contas: podeVer.contas }} />
                </Caixa>
              </section>
            )}
            {podeVer.contas && (
              <section aria-labelledby="despesas-do-mes" className="flex min-w-0 flex-col gap-4">
                <Titulo id="despesas-do-mes" link={{ href: levarSelecao("/contas/pagar", query), rotulo: "Ver contas a pagar" }}>
                  Despesas
                </Titulo>
                <Caixa>
                  <ParaOndeVai selecao={selecao} hoje={hoje} />
                </Caixa>
              </section>
            )}
          </div>

          {temIndicadores && (
            <section aria-labelledby="indicadores-do-mes" className="mt-10">
              <Titulo id="indicadores-do-mes" link={{ href: levarSelecao("/dre", query), rotulo: "Abrir o DRE" }}>
                Indicadores de {mes}
              </Titulo>
              <p className="mt-1 text-sm text-muted-foreground">
                Contra {rotuloDoMes(selecao.comparar)}. O faturamento é de competência; a margem de contribuição, o ponto
                de equilíbrio e as contas pagas, de caixa. O mês em andamento aparece como parcial.
              </p>
              <Suspense fallback={<IndicadoresCarregando />}>
                <IndicadoresDoMes selecao={selecao} />
              </Suspense>
              <details className="mt-6 rounded-[20px] bg-card p-4 sm:p-5">
                <summary className="cursor-pointer font-heading text-lg font-medium">Como calculamos</summary>
                <p className="mt-2 text-sm text-muted-foreground">
                  Cada número tem uma premissa. Elas ficam aqui, e não escondidas no código, para quem lê poder discordar
                  da conta.
                </p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  {PREMISSAS.map((p) => (
                    <div key={p.rotulo} className="rounded-lg bg-muted/50 p-3">
                      <dt className="text-sm font-medium text-foreground">{p.rotulo}</dt>
                      <dd className="mt-1 text-sm text-muted-foreground">{p.texto}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </section>
          )}
        </>
      )}
    </>
  );
}

export default function Dashboard({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-12 w-72 rounded-lg" />
            <NumerosCarregando />
          </div>
        }
      >
        <Conteudo busca={searchParams} />
      </Suspense>
    </div>
  );
}
