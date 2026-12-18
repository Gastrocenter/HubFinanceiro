import { AlarmClock, ArrowUpRight, Banknote, TrendingUp, Wallet } from "lucide-react";
import { comFiltros, lerFiltros } from "@/contas/filtros";
import { periodoDoMes } from "@/contas/periodo";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { levarSelecao, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { Skeleton } from "@/components/ui/skeleton";
import { lerIndicadoresDoMes, lerReceitaDoMes, lerResultado, mesCorrente } from "./dados";

/** Que número cada perfil vê: cada um confere a permissão da tela dona (issue 54). */
export type PodeVerNumeros = { receita: boolean; contas: boolean; indicadores: boolean };

export function NumerosCarregando() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
      <Skeleton className="h-40 rounded-[20px] xl:col-span-2" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-40 rounded-[20px]" />
      ))}
    </div>
  );
}

/**
 * Os cinco números do Dashboard (issue 54): resultado, receita de produção, margem de contribuição, vencido em aberto e a
 * pagar do mês. Nenhum número é novo: cada um é o mesmo da tela dona, e o bloco leva para ela, já filtrada. O resultado
 * é o destaque; os outros quatro têm o mesmo tamanho.
 */
export async function NumerosDoMes({
  selecao,
  query,
  hoje,
  pode,
}: {
  selecao: Selecao;
  query: string;
  hoje: string;
  pode: PodeVerNumeros;
}) {
  const [resultado, resultadoAntes, receita, receitaAntes, indicadores, indicadoresAntes] = await Promise.all([
    pode.contas ? lerResultado(selecao.mes, selecao.aba) : null,
    pode.contas ? lerResultado(selecao.comparar, selecao.aba) : null,
    pode.receita ? lerReceitaDoMes(selecao.mes, selecao.aba) : null,
    pode.receita ? lerReceitaDoMes(selecao.comparar, selecao.aba) : null,
    pode.indicadores ? lerIndicadoresDoMes(selecao.mes, selecao.aba) : null,
    pode.indicadores ? lerIndicadoresDoMes(selecao.comparar, selecao.aba) : null,
  ]);
  const contra = rotuloDoMes(selecao.comparar);
  const aviso = avisoDoMes(selecao.mes, mesCorrente());
  const linha = (
    atual: bigint,
    anterior: bigint | null,
    opcoes: { polaridade?: "positiva" | "negativa"; superficie?: "tile" | "escuro" } = {},
  ) => <LinhaDeVariacao v={variacao(atual, anterior)} contra={contra} aviso={aviso} {...opcoes} />;

  const filtros = lerFiltros({}, hoje);
  const contasAPagar = (situacao: "aberta" | "vencida") =>
    comFiltros("/contas/pagar", filtros, { ...selecao, ...periodoDoMes(selecao.mes), situacoes: [situacao] }, hoje);
  const comparadoTemContas = resultadoAntes !== null && resultadoAntes.contas > 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
      {resultado && (
        <div className="sm:col-span-2 [&>*]:h-full">
          <BlocoDoMes
            fundo="escuro"
            titulo="Resultado"
            Icone={Wallet}
            valor={formatarReais(resultado.realizado)}
            href={levarSelecao("/dre", query)}
            variacao={linha(
              arredondarParaCentavos(resultado.realizado),
              comparadoTemContas ? arredondarParaCentavos(resultadoAntes.realizado) : null,
              { superficie: "escuro" },
            )}
          >
            Recebido menos pago em {rotuloDoMes(selecao.mes)}
          </BlocoDoMes>
        </div>
      )}

      {receita && (
        <BlocoDoMes
          fundo="oliva"
          titulo="Receita de produção"
          Icone={Banknote}
          valor={formatarReais(receita.bruto)}
          href={levarSelecao("/receita", query)}
          variacao={linha(
            arredondarParaCentavos(receita.bruto),
            receitaAntes && receitaAntes.procedimentos > 0 ? arredondarParaCentavos(receitaAntes.bruto) : null,
          )}
        >
          {receita.procedimentos.toLocaleString("pt-BR")} procedimentos, por competência
        </BlocoDoMes>
      )}

      {indicadores && (
        <BlocoDoMes
          fundo="azul"
          titulo="Margem de contribuição"
          Icone={TrendingUp}
          valor={indicadores.percentualDeContribuicao?.texto ?? "—"}
          href={levarSelecao("/dre", query)}
          variacao={
            indicadores.margemDeContribuicao !== null &&
            indicadoresAntes?.margemDeContribuicao != null &&
            indicadoresAntes.procedimentos > 0
              ? linha(indicadores.margemDeContribuicao, indicadoresAntes.margemDeContribuicao)
              : undefined
          }
        >
          {indicadores.margemDeContribuicao === null
            ? "Ainda sem cálculo neste mês"
            : `${formatarCentavos(indicadores.margemDeContribuicao)} sobre a receita recebida`}
        </BlocoDoMes>
      )}

      {resultado && (
        <>
          <BlocoDoMes
            fundo="amarelo"
            titulo="Vencido em aberto"
            Icone={AlarmClock}
            valor={formatarReais(resultado.vencidoAPagar)}
            href={contasAPagar("vencida")}
          >
            A pagar, vencido em {rotuloDoMes(selecao.mes)}. A receber vencido: {formatarReais(resultado.vencidoAReceber)}
          </BlocoDoMes>
          <BlocoDoMes
            fundo="rosa"
            titulo="A pagar no mês"
            Icone={ArrowUpRight}
            valor={formatarReais(resultado.aPagar)}
            href={contasAPagar("aberta")}
            variacao={linha(
              arredondarParaCentavos(resultado.aPagar),
              comparadoTemContas ? arredondarParaCentavos(resultadoAntes.aPagar) : null,
              { polaridade: "negativa" },
            )}
          >
            Em aberto, vencendo até o fim de {rotuloDoMes(selecao.mes)}
          </BlocoDoMes>
        </>
      )}
    </div>
  );
}
