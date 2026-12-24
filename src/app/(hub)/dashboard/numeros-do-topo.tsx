import Link from "next/link";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { levarSelecao, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Skeleton } from "@/components/ui/skeleton";
import { LinkDaTela, Regime } from "./bloco";
import { TriangleAlert } from "lucide-react";
import { INICIO_DO_DRE, type Regime as RegimeDoDre } from "@/dre/dre";
import { lerDreDoIntervalo, lerIndicadoresDoMes, lerMesParcial, lerReceitaDoMes, lerResultado, mesCorrente } from "./dados";
import { linkDasVencidas, linkDoDre, linkDoIndicador } from "./links";

/** Que número cada perfil vê: cada um confere a permissão da tela dona (issue 54). */
export type PodeVerNumeros = { receita: boolean; contas: boolean; indicadores: boolean };

export function NumerosCarregando() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-2xl" />
      ))}
    </div>
  );
}

/** Um número do topo: título, regime, valor, variação, uma linha de contexto e o link para onde ele é explicado. */
function Numero({
  titulo,
  regime,
  valor,
  variacao: linha,
  link,
  children,
}: {
  titulo: string;
  regime: "competência" | "caixa";
  valor: string;
  variacao?: React.ReactNode;
  link: { href: string; rotulo: string };
  children: React.ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-medium text-muted-foreground">{titulo}</h3>
        <Regime tipo={regime} />
      </header>
      <div className="flex flex-col gap-1.5">
        <p className="text-[1.65rem] leading-none font-semibold tracking-tight tabular-nums sm:text-3xl">{valor}</p>
        {linha}
      </div>
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">{children}</div>
      <LinkDaTela href={link.href} className="mt-auto self-start text-xs">
        {link.rotulo}
      </LinkDaTela>
    </article>
  );
}

/**
 * Os quatro números executivos (redesenho de 23/12/2026): faturamento líquido, resultado do mês, margem de contribuição
 * e posição financeira. Nenhum número é novo — cada um é o mesmo da tela dona — e todos têm o mesmo tamanho:
 * - faturamento líquido: o `liquido` da receita (competência);
 * - resultado do mês: o resultado realizado, recebido − pago (caixa). O EBITDA está em revisão (issue 55);
 * - margem de contribuição: a linha do DRE gerencial (caixa);
 * - posição financeira: o resultado previsto, realizado + a receber − a pagar até o fim do mês. O vencido fica fora do
 *   previsto e aparece à parte, como no glossário.
 * Na competência (issue 50), o resultado do mês passa a ser o resultado antes do investimento do DRE por competência, e
 * a margem de contribuição sai do mesmo DRE; mês com repasse em aberto ganha o aviso de parcial, com a quantidade.
 */
export async function NumerosDoTopo({
  selecao,
  query,
  hoje,
  regime,
  pode,
}: {
  selecao: Selecao;
  query: string;
  hoje: string;
  regime: RegimeDoDre;
  pode: PodeVerNumeros;
}) {
  const competencia = regime === "competencia";
  const dreDe = (mes: string) =>
    pode.contas && competencia && mes >= INICIO_DO_DRE ? lerDreDoIntervalo(selecao.aba, mes, mes, "competencia") : null;
  const [resultado, resultadoAntes, receita, receitaAntes, indicadores, indicadoresAntes, dre, dreAntes, parcial] = await Promise.all([
    pode.contas ? lerResultado(selecao.mes, selecao.aba) : null,
    pode.contas ? lerResultado(selecao.comparar, selecao.aba) : null,
    pode.receita ? lerReceitaDoMes(selecao.mes, selecao.aba) : null,
    pode.receita ? lerReceitaDoMes(selecao.comparar, selecao.aba) : null,
    pode.indicadores ? lerIndicadoresDoMes(selecao.mes, selecao.aba, regime) : null,
    pode.indicadores ? lerIndicadoresDoMes(selecao.comparar, selecao.aba, regime) : null,
    dreDe(selecao.mes),
    dreDe(selecao.comparar),
    pode.contas && competencia && selecao.mes >= INICIO_DO_DRE ? lerMesParcial(selecao.mes, selecao.aba) : null,
  ]);
  const mes = rotuloDoMes(selecao.mes);
  const contra = rotuloDoMes(selecao.comparar);
  const aviso = avisoDoMes(selecao.mes, mesCorrente());
  const linha = (atual: bigint, anterior: bigint | null, polaridade: "positiva" | "negativa" = "positiva") => (
    <LinhaDeVariacao
      v={variacao(atual, anterior)}
      contra={contra}
      aviso={aviso}
      polaridade={polaridade}
      superficie="cartao"
      // Num cartão estreito o texto quebra dentro da pílula, com a seta ao lado, em vez de a seta ficar sozinha.
      className="flex-nowrap items-start rounded-xl"
    />
  );
  const comparadoTemContas = resultadoAntes !== null && resultadoAntes.contas > 0;
  const comparadoTemProducao = receitaAntes !== null && receitaAntes.procedimentos > 0;
  const resultadoCompetencia = dre ? dre.antesDoInvestimento[selecao.mes] : null;
  const resultadoCompetenciaAntes = dreAntes ? dreAntes.antesDoInvestimento[selecao.comparar] : null;

  return (
    <div className="flex flex-col gap-3">
      {parcial && (
        <p role="status" className="flex gap-2 rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {mes} ainda é parcial na competência: {parcial.semRepasse.toLocaleString("pt-BR")} de{" "}
          {parcial.procedimentos.toLocaleString("pt-BR")} procedimentos estão sem repasse. O resultado e a margem vão mudar
          quando o repasse fechar; o Hub não estima o que falta.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {receita && (
        <Numero
          titulo="Faturamento líquido"
          regime="competência"
          valor={formatarReais(receita.liquido)}
          variacao={linha(
            arredondarParaCentavos(receita.liquido),
            comparadoTemProducao ? arredondarParaCentavos(receitaAntes.liquido) : null,
          )}
          link={
            pode.indicadores
              ? { href: linkDoIndicador(query, "faturamento"), rotulo: "Ver tendência" }
              : { href: levarSelecao("/receita", query), rotulo: "Ver a receita" }
          }
        >
          <p>
            Bruto {formatarReais(receita.bruto)} − glosa {formatarReais(receita.glosa)} ·{" "}
            {receita.procedimentos.toLocaleString("pt-BR")} procedimentos
          </p>
        </Numero>
      )}

      {resultado && competencia && (
        <Numero
          titulo="Resultado do mês"
          regime="competência"
          valor={resultadoCompetencia === null ? "—" : formatarReais(resultadoCompetencia)}
          variacao={
            resultadoCompetencia === null
              ? undefined
              : linha(
                  arredondarParaCentavos(resultadoCompetencia),
                  resultadoCompetenciaAntes === null ? null : arredondarParaCentavos(resultadoCompetenciaAntes),
                )
          }
          link={{ href: linkDoDre(query, regime), rotulo: "Abrir o DRE" }}
        >
          <p>
            {resultadoCompetencia === null
              ? "O DRE por competência começa em outubro de 2026."
              : `Produção e repasse médico de ${mes}, e as contas lançadas no mês, antes do investimento`}
          </p>
        </Numero>
      )}

      {resultado && !competencia && (
        <Numero
          titulo="Resultado do mês"
          regime="caixa"
          valor={formatarReais(resultado.realizado)}
          variacao={linha(
            arredondarParaCentavos(resultado.realizado),
            comparadoTemContas ? arredondarParaCentavos(resultadoAntes.realizado) : null,
          )}
          link={{ href: levarSelecao("/dre", query), rotulo: "Abrir o DRE" }}
        >
          <p>
            Recebido {formatarReais(resultado.recebido)} − pago {formatarReais(resultado.pago)} em {mes}
          </p>
        </Numero>
      )}

      {indicadores && (
        <Numero
          titulo="Margem de contribuição"
          regime={competencia ? "competência" : "caixa"}
          valor={indicadores.percentualDeContribuicao?.texto ?? "—"}
          variacao={
            indicadores.margemDeContribuicao !== null &&
            indicadoresAntes?.margemDeContribuicao != null &&
            indicadoresAntes.procedimentos > 0
              ? linha(indicadores.margemDeContribuicao, indicadoresAntes.margemDeContribuicao)
              : undefined
          }
          link={{ href: linkDoIndicador(query, "margem"), rotulo: "Ver tendência" }}
        >
          <p>
            {indicadores.margemDeContribuicao === null
              ? "Ainda sem cálculo neste mês: o DRE gerencial não tem esse mês."
              : `${formatarCentavos(indicadores.margemDeContribuicao)} sobre a ${competencia ? "produção líquida" : "receita recebida"}, depois dos custos variáveis`}
          </p>
        </Numero>
      )}

      {resultado && (
        <Numero
          titulo="Posição financeira"
          regime="caixa"
          valor={formatarReais(resultado.previsto)}
          variacao={linha(
            arredondarParaCentavos(resultado.previsto),
            comparadoTemContas ? arredondarParaCentavos(resultadoAntes.previsto) : null,
          )}
          link={{ href: "#entradas-e-saidas", rotulo: "Ver o mês" }}
        >
          <p>
            Previsto até o fim de {mes}: realizado + {formatarReais(resultado.aReceber)} a receber −{" "}
            {formatarReais(resultado.aPagar)} a pagar
          </p>
          <p className="border-t pt-2 text-xs">
            {/* O vencido não entra no previsto (glossário): é risco, mostrado à parte. */}
            Fora do previsto, vencido em aberto:{" "}
            <Link href={linkDasVencidas("pagar", selecao, hoje)} className="font-medium text-foreground underline-offset-2 hover:underline">
              {formatarReais(resultado.vencidoAPagar)} a pagar
            </Link>{" "}
            ·{" "}
            <Link href={linkDasVencidas("receber", selecao, hoje)} className="font-medium text-foreground underline-offset-2 hover:underline">
              {formatarReais(resultado.vencidoAReceber)} a receber
            </Link>
          </p>
        </Numero>
      )}
      </div>
    </div>
  );
}
