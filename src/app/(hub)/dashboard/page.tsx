import { Suspense } from "react";
import { temPermissao } from "@/dominio/permissoes";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, levarSelecao, lerSelecao, paraQuery, valores, type Busca } from "@/dominio/selecao";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { saudacao } from "@/painel/dashboard";
import { lerIndicadorEscolhido } from "@/painel/indicador-em-foco";
import { lerRegime } from "@/dre/dre";
import { SeletorDeRegime } from "@/components/seletor-de-regime";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { Skeleton } from "@/components/ui/skeleton";
import { Secao } from "./bloco";
import { FalhaDoBloco } from "./falha-do-bloco";
import { IndicadorCarregando, IndicadorEmFoco } from "./indicador-em-foco";
import { NumerosCarregando, NumerosDoTopo } from "./numeros-do-topo";
import { Producao } from "./producao";
import { EntradasESaidas } from "./entradas-e-saidas";
import { ParaOndeVai } from "./para-onde-vai";

export const metadata = { title: "Dashboard · Hub Financeiro" };

/** A hora de agora em São Paulo (0–23), para a saudação. */
function horaEmSaoPaulo(): number {
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date());
  return Number(hora);
}

/** Cada bloco carrega e falha sozinho: uma leitura lenta não segura os outros, e um erro não derruba a tela. */
function Caixa({ children, titulo, altura = "h-80" }: { children: React.ReactNode; titulo: string; altura?: string }) {
  return (
    <FalhaDoBloco titulo={titulo}>
      <Suspense fallback={<Skeleton className={`${altura} rounded-2xl`} />}>{children}</Suspense>
    </FalhaDoBloco>
  );
}

/**
 * O Dashboard executivo (issue 54, redesenho de 23/12/2026): analisa e não executa. Em ordem:
 * 1. cabeçalho com unidade, período e comparação, valendo para a tela inteira;
 * 2. quatro números do mesmo tamanho — faturamento líquido, resultado do mês, margem de contribuição, posição financeira;
 * 3. entradas e saídas: o caixa do mês numa linha e os 12 meses até ele;
 * 4. despesas por categoria;
 * 5. produção por unidade e por profissional;
 * 6. os indicadores gerenciais, um em foco por vez.
 * O botão Caixa × Competência (issue 50) fica no cabeçalho; caixa é o padrão.
 * Vencimentos não voltam (decisão de 18/12/2026, mantida em 23/12): o vencido aparece só como risco, na posição
 * financeira, e leva para Contas. Cada bloco só aparece para quem abre a tela dona dele. Superfície neutra só aqui.
 */
async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("acessar_painel");
  const pode = (acao: Parameters<typeof temPermissao>[1]) => temPermissao(sessao.perfis, acao);

  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  const contas = pode("ver_contas");
  const repasse = pode("ver_repasse");
  const receita = pode("ver_receita");
  const temNumeros = contas || receita || repasse;
  const temIndicadores = contas && receita && repasse;
  const mes = rotuloDoMes(selecao.mes);
  const escolhido = lerIndicadorEscolhido(valores(endereco, "indicador")[0]);
  // Caixa × Competência (issue 50, decisão de 16/12/2026): muda o resultado do mês, a margem de contribuição e o ponto
  // de equilíbrio. Entradas e saídas, despesas e posição financeira são caixa por natureza; o faturamento, competência.
  const regime = lerRegime(valores(endereco, "regime")[0]);
  const temProducao = receita || (selecao.aba === "todas" && (contas || repasse));

  return (
    <>
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-heading text-[1.75rem] leading-tight font-medium tracking-tight md:text-[2.125rem]">Dashboard</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{saudacao(horaEmSaoPaulo())}. Este é o financeiro da clínica em {mes}.</p>
        </div>
        {temNumeros && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
            <AbasDeUnidade hoje={hoje} />
            {contas && <SeletorDeRegime regime={regime} caminho="/dashboard" query={query} rotulo="Regime do resultado e das margens" />}
            <ControleDePeriodo hoje={hoje} comparar />
          </div>
        )}
      </header>

      {!temNumeros ? (
        <p className="mt-6 text-sm text-muted-foreground">Seu perfil ainda não tem telas do financeiro.</p>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {(contas || receita) && (
            <section aria-label={`Números de ${mes}`}>
              <FalhaDoBloco titulo="os números do mês">
                <Suspense fallback={<NumerosCarregando />}>
                  <NumerosDoTopo selecao={selecao} query={query} hoje={hoje} regime={regime} pode={{ receita, contas, indicadores: temIndicadores }} />
                </Suspense>
              </FalhaDoBloco>
            </section>
          )}

          {contas && (
            <Secao
              id="entradas-e-saidas"
              titulo="Entradas e saídas"
              descricao={`O caixa de ${mes} e dos 12 meses até ele.`}
              link={{ href: levarSelecao("/dre", query), rotulo: "Abrir o DRE" }}
              className="scroll-mt-20"
            >
              <Caixa titulo="as entradas e saídas" altura="h-[28rem]">
                <EntradasESaidas selecao={selecao} hoje={hoje} />
              </Caixa>
            </Secao>
          )}

          {(contas || temProducao) && (
            <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              {contas && (
                <Secao id="despesas" titulo="Despesas por categoria" descricao="As maiores do mês, pelo pago.">
                  <Caixa titulo="as despesas">
                    <ParaOndeVai selecao={selecao} hoje={hoje} />
                  </Caixa>
                </Secao>
              )}
              {temProducao && (
                <Secao
                  id="producao"
                  titulo="Produção"
                  descricao="Por unidade e por profissional."
                  link={receita ? { href: levarSelecao("/receita", query), rotulo: "Ver a receita" } : undefined}
                >
                  <Caixa titulo="a produção" altura="h-72">
                    <Producao selecao={selecao} colunas={{ receita, repasse, contas }} />
                  </Caixa>
                </Secao>
              )}
            </div>
          )}

          {temIndicadores && (
            <Secao
              id="indicadores"
              titulo="Indicadores gerenciais"
              descricao={`Escolha um para ver a tendência e a conta. Comparado com ${rotuloDoMes(selecao.comparar)}.`}
              painel={false}
              className="scroll-mt-20 pt-3"
            >
              <FalhaDoBloco titulo="os indicadores">
                <Suspense fallback={<IndicadorCarregando />}>
                  <IndicadorEmFoco selecao={selecao} query={query} escolhido={escolhido} regime={regime} />
                </Suspense>
              </FalhaDoBloco>
            </Secao>
          )}
        </div>
      )}
    </>
  );
}

export default function Dashboard({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="dashboard-finora mx-auto w-full min-w-0 max-w-7xl bg-background p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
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
