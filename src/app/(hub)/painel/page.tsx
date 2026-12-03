import { Suspense } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { cn } from "cn";
import { temPermissao } from "@/dominio/permissoes";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, levarSelecao, lerSelecao, paraQuery, type Busca } from "@/dominio/selecao";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { saudacao } from "@/painel/dashboard";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { IndicadoresCarregando, IndicadoresDoMes } from "../indicadores/indicadores-do-mes";
import { ResultadoCarregando, ResultadoDoMes } from "./resultado-do-mes";
import { UnidadesDoMes } from "./unidades-do-mes";
import { EntradasESaidas } from "./entradas-e-saidas";
import { ParaOndeVai } from "./para-onde-vai";
import { Atencao, ProximosVencimentos, type PodeVer } from "./acoes-do-dia";

/** A hora de agora em São Paulo (0–23), para a saudação. */
function horaEmSaoPaulo(): number {
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date());
  return Number(hora);
}

/** Cada caixa carrega sozinha: uma leitura lenta não segura as outras. */
function Caixa({ children, altura = "h-80" }: { children: React.ReactNode; altura?: string }) {
  return <Suspense fallback={<Skeleton className={`${altura} rounded-[20px]`} />}>{children}</Suspense>;
}

/**
 * O painel no formato do dashboard do finora: saudação e período no topo; os quatro números do mês; as unidades; à
 * esquerda, entradas × saídas e os próximos vencimentos; à direita, "Atenção" e as maiores despesas; e, no fim, os
 * indicadores do mês. Cada parte só aparece para quem abre a tela de onde ela vem, e a própria tela confere de novo.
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

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.7rem] leading-tight font-medium md:text-[2.125rem]">{saudacao(horaEmSaoPaulo())}</h1>
          <p className="mt-0.5 text-muted-foreground">Veja como está o financeiro da clínica.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {temNumeros && <ControleDePeriodo hoje={hoje} />}
          {podeVer.contas && (
            <>
              <Link href={levarSelecao("/contas/pagar", query)} className={buttonVariants()}>
                <ArrowUpRight aria-hidden />
                Contas a pagar
              </Link>
              <Link href={levarSelecao("/contas/receber", query)} className={cn(buttonVariants(), "bg-tile-pink text-tile-foreground hover:bg-tile-pink/80")}>
                <ArrowDownLeft aria-hidden />
                Contas a receber
              </Link>
            </>
          )}
        </div>
      </header>

      {!temNumeros && !temAtencao ? (
        <p className="mt-6 text-sm text-muted-foreground">Seu perfil ainda não tem telas do financeiro.</p>
      ) : (
        <>
          {temNumeros && <AbasDeUnidade hoje={hoje} className="mt-4" />}

          {podeVer.contas && (
            <section aria-label={`Resultado de ${rotuloDoMes(selecao.mes)}`} className="mt-5">
              <Suspense fallback={<ResultadoCarregando />}>
                <ResultadoDoMes selecao={selecao} />
              </Suspense>
            </section>
          )}

          {temNumeros && (
            <div className="mt-4">
              <Caixa altura="h-44">
                <UnidadesDoMes selecao={selecao} colunas={{ receita, repasse: podeVer.repasse, contas: podeVer.contas }} />
              </Caixa>
            </div>
          )}

          <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              {podeVer.contas && (
                <>
                  <Caixa>
                    <EntradasESaidas selecao={selecao} hoje={hoje} />
                  </Caixa>
                  <Caixa>
                    <ProximosVencimentos aba={selecao.aba} hoje={hoje} />
                  </Caixa>
                </>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              {temAtencao && (
                <Caixa altura="h-56">
                  <Atencao aba={selecao.aba} hoje={hoje} pode={podeVer} />
                </Caixa>
              )}
              {podeVer.contas && (
                <Caixa>
                  <ParaOndeVai selecao={selecao} hoje={hoje} />
                </Caixa>
              )}
            </div>
          </div>

          {temIndicadores && (
            <section aria-labelledby="indicadores-do-mes" className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="indicadores-do-mes" className="text-xl font-medium">
                  Indicadores de {rotuloDoMes(selecao.mes)}
                </h2>
                <Link href={levarSelecao("/indicadores", query)} className="text-sm font-medium underline-offset-4 hover:underline">
                  Como calculamos
                </Link>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Contra {rotuloDoMes(selecao.comparar)}. Receita e repasse por competência; contas pagas pelo dia do
                pagamento.
              </p>
              <Suspense fallback={<IndicadoresCarregando />}>
                <IndicadoresDoMes selecao={selecao} />
              </Suspense>
            </section>
          )}
        </>
      )}
    </>
  );
}

export default function Painel({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-12 w-72 rounded-lg" />
            <ResultadoCarregando />
          </div>
        }
      >
        <Conteudo busca={searchParams} />
      </Suspense>
    </div>
  );
}
