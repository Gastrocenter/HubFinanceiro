import Link from "next/link";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { levarSelecao, type Selecao } from "@/dominio/selecao";
import { variacao, type Variacao } from "@/dominio/variacao";
import { avisoDoMes } from "@/components/linha-de-variacao";
import { cn } from "cn";
import { Skeleton } from "@/components/ui/skeleton";
import { LinkDaTela, Regime } from "./bloco";
import { ArrowDownRight, ArrowUpRight, Equal, FileText, Minus, Percent, Receipt, TriangleAlert, Wallet, type LucideIcon } from "lucide-react";
import { INICIO_DO_DRE, type Regime as RegimeDoDre } from "@/dre/dre";
import { lerDreDoIntervalo, lerIndicadoresDoMes, lerMesParcial, lerReceitaDoMes, lerResultado, mesCorrente } from "./dados";
import { linkDasVencidas, linkDoDre, linkDoIndicador } from "./links";

/** Que número cada perfil vê: cada um confere a permissão da tela dona (issue 54). */
export type PodeVerNumeros = { receita: boolean; contas: boolean; indicadores: boolean };

export function NumerosCarregando() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-[1.25rem]" />
      ))}
    </div>
  );
}

/** A cor do cartão segue o que o número é, como no finora: receita rosa, resultado amarelo, margem oliva, posição preta. */
type Cor = "rosa" | "amarelo" | "oliva" | "escuro";

const FUNDO: Record<Cor, string> = {
  rosa: "em-tile bg-tile-pink",
  amarelo: "em-tile bg-tile-yellow",
  oliva: "em-tile bg-tile-olive",
  // O preto do menu, igual nos dois temas, com o texto claro e os traços em branco translúcido.
  escuro:
    "bg-sidebar text-sidebar-foreground [--border:rgb(255_255_255/0.16)] [--foreground:#f4efe2] [--muted-foreground:rgb(244_239_226/0.74)]",
};

const SENTIDO = {
  alta: { icone: ArrowUpRight, palavra: "alta" },
  queda: { icone: ArrowDownRight, palavra: "queda" },
  igual: { icone: Equal, palavra: "sem mudança" },
} as const;

/**
 * A variação no canto do cartão, curta como no finora ("↘ −12%"): uma pílula creme com o percentual e, no mês em
 * andamento, "parcial". A diferença em reais e o mês comparado ficam no texto para o leitor de tela e no título (hover).
 * A cor do ícone diz se melhorou; o sinal e a seta dizem o sentido.
 */
function PilulaDeVariacao({ v, contra, aviso }: { v: Variacao; contra: string; aviso?: string }) {
  const sentido = v.sentido ? SENTIDO[v.sentido] : null;
  const Icone = sentido?.icone ?? Minus;
  const completo = sentido ? `${v.percentual} (${v.diferenca}) vs ${contra}` : `sem dado em ${contra}`;
  const cor = v.sentido === "alta" ? "text-tile-alta" : v.sentido === "queda" ? "text-tile-queda" : "";
  return (
    <span
      title={aviso ? `${completo} · ${aviso}` : completo}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#fffbf0] px-2 py-0.5 text-xs font-bold whitespace-nowrap text-[#141312] tabular-nums"
    >
      <Icone className={cn("size-3.5 shrink-0", cor)} aria-hidden />
      <span className="sr-only">
        {sentido ? `${sentido.palavra}: ` : ""}
        {completo}
        {aviso ? `, ${aviso}` : ""}
      </span>
      <span aria-hidden>
        {v.percentual}
        {aviso && sentido && <span className="font-medium opacity-75"> · {aviso}</span>}
      </span>
    </span>
  );
}

/**
 * Um número do topo no padrão do finora: ícone e título, a variação no canto, o valor grande numa linha só, uma linha de
 * contexto e, embaixo, o link para onde ele é explicado e o selo do regime.
 */
function Numero({
  cor,
  icone: Icone,
  titulo,
  regime,
  valor,
  variacao: pilula,
  link,
  children,
}: {
  cor: Cor;
  icone: LucideIcon;
  titulo: string;
  regime: "competência" | "caixa";
  valor: string;
  variacao?: React.ReactNode;
  link: { href: string; rotulo: string };
  children: React.ReactNode;
}) {
  return (
    <article className={cn("flex min-w-0 flex-col gap-2 rounded-[1.25rem] px-[1.125rem] py-4", FUNDO[cor])}>
      <header className="flex items-start justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 font-heading text-base leading-snug font-medium">
          <Icone className="size-[1.125rem] shrink-0" strokeWidth={1.7} aria-hidden />
          <span className="truncate">{titulo}</span>
        </h3>
        {pilula}
      </header>
      <p className="mt-1 font-heading text-[1.75rem] leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums">
        {valor}
      </p>
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">{children}</div>
      <footer className="mt-auto flex items-center justify-between gap-2 pt-1">
        <LinkDaTela href={link.href} className="text-xs">
          {link.rotulo}
        </LinkDaTela>
        <Regime tipo={regime} />
      </footer>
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
  // Todos os números do topo são de "subir é bom"; a polaridade negativa fica para o vencido, que não tem pílula.
  const linha = (atual: bigint, anterior: bigint | null) => (
    <PilulaDeVariacao v={variacao(atual, anterior)} contra={contra} aviso={aviso} />
  );
  const comparadoTemContas = resultadoAntes !== null && resultadoAntes.contas > 0;
  const comparadoTemProducao = receitaAntes !== null && receitaAntes.procedimentos > 0;
  const resultadoCompetencia = dre ? dre.antesDoInvestimento[selecao.mes] : null;
  const resultadoCompetenciaAntes = dreAntes ? dreAntes.antesDoInvestimento[selecao.comparar] : null;

  return (
    <div className="flex flex-col gap-3">
      {parcial && (
        <p role="status" className="flex gap-2 rounded-[1.25rem] bg-tile-yellow/45 px-[1.125rem] py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {mes} ainda é parcial na competência: {parcial.semRepasse.toLocaleString("pt-BR")} de{" "}
          {parcial.procedimentos.toLocaleString("pt-BR")} procedimentos estão sem repasse. O resultado e a margem vão mudar
          quando o repasse fechar; o Hub não estima o que falta.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {receita && (
        <Numero
          cor="rosa"
          icone={Receipt}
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
          cor="amarelo"
          icone={FileText}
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
          cor="amarelo"
          icone={FileText}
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
          cor="oliva"
          icone={Percent}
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
          cor="escuro"
          icone={Wallet}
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
