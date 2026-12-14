import {
  Activity,
  Banknote,
  CalendarOff,
  Clock,
  Gauge,
  Percent,
  PiggyBank,
  Scale,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { formatarCentavos } from "@/dominio/formatar-reais";
import { coberturaDoEquilibrio, PREMISSAS } from "@/dominio/indicadores-financeiros";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { INICIO_DO_DRE } from "@/dre/dre";
import { ROTULO_DA_ABA, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { lerIndicadoresDoMes, mesCorrente } from "../painel/dados";
import { CartaoDeIndicador } from "./cartao-de-indicador";

const premissa = (rotulo: string) => PREMISSAS.find((p) => p.rotulo === rotulo)?.texto;

const reais = (centavos: bigint | null) => (centavos === null ? "—" : formatarCentavos(centavos));

/** "% da receita operacional" com inteiro, para a legenda da barra do ponto de equilíbrio. */
const emPorcento = (fracao: number) => `${Math.round(fracao * 100)}%`;

export function IndicadoresCarregando() {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-xl" />
      ))}
    </div>
  );
}

/**
 * O dashboard executivo do mês e da aba escolhidos. Cada número vem de uma fonte que o Hub já tem (receita, DRE,
 * resultado e recebimentos); quando a fonte não existe, o cartão mostra "—" e o motivo, nunca um zero inventado.
 */
export async function IndicadoresDoMes({ selecao }: { selecao: Selecao }) {
  const [i, anterior] = await Promise.all([
    lerIndicadoresDoMes(selecao.mes, selecao.aba),
    lerIndicadoresDoMes(selecao.comparar, selecao.aba),
  ]);
  const contra = rotuloDoMes(selecao.comparar);
  const aviso = avisoDoMes(selecao.mes, mesCorrente());
  const anteriorTemProducao = anterior.procedimentos > 0;

  const comparado = (valor: bigint | null, doAnterior: bigint | null) =>
    valor === null || doAnterior === null || !anteriorTemProducao ? null : variacao(valor, doAnterior);

  const linha = (valor: bigint | null, doAnterior: bigint | null, polaridade: "positiva" | "negativa" = "positiva") => {
    const v = comparado(valor, doAnterior);
    return v ? (
      <LinhaDeVariacao v={v} contra={contra} aviso={aviso} polaridade={polaridade} />
    ) : null;
  };

  if (i.procedimentos === 0) {
    return (
      <Empty className="mt-6 rounded-[20px] bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarOff />
          </EmptyMedia>
          <EmptyTitle>Sem produção em {rotuloDoMes(selecao.mes)}</EmptyTitle>
          <EmptyDescription>
            Não há procedimentos desse mês no Hub em {ROTULO_DA_ABA[selecao.aba]}. Faturamento, ticket e margens ficam
            vazios até a receita ser sincronizada.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const cobertura = coberturaDoEquilibrio(i);

  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <CartaoDeIndicador
        rotulo="Faturamento bruto"
        valor={reais(i.bruto)}
        Icone={Banknote}
        fundo="amarelo"
        dica="Soma dos procedimentos do mês antes de glosa, na competência da receita."
        variacao={linha(i.bruto, anterior.bruto)}
        detalhe={`${i.procedimentos.toLocaleString("pt-BR")} procedimentos · glosa ${reais(i.glosa)}`}
      />

      <CartaoDeIndicador
        rotulo="Faturamento líquido"
        valor={reais(i.liquido)}
        Icone={Wallet}
        fundo="rosa"
        dica="Bruto menos a glosa, mais o recuperado. É a receita sobre a qual as margens são calculadas."
        variacao={linha(i.liquido, anterior.liquido)}
        detalhe={`Glosa ${i.taxaDeGlosa?.texto ?? "—"} do bruto`}
      />

      <CartaoDeIndicador
        rotulo="Margem de contribuição"
        valor={i.percentualDeContribuicao?.texto ?? "—"}
        Icone={TrendingUp}
        fundo="oliva"
        dica={premissa("Margem de contribuição")}
        barra={
          i.percentualDeContribuicao
            ? { fracao: i.percentualDeContribuicao.fracao, rotulo: "Sobre a receita operacional recebida" }
            : undefined
        }
        variacao={linha(i.margemDeContribuicao, anterior.margemDeContribuicao)}
        detalhe={
          i.margemDeContribuicao === null
            ? `Ainda sem cálculo: o DRE gerencial começa em ${rotuloDoMes(INICIO_DO_DRE)}.`
            : i.percentualDeContribuicao === null
              ? "Ainda sem cálculo: nenhuma receita operacional foi recebida neste mês."
              : `${reais(i.margemDeContribuicao)} depois dos custos e despesas variáveis`
        }
      />

      <CartaoDeIndicador
        rotulo="EBITDA gerencial"
        valor={reais(i.ebitda)}
        Icone={PiggyBank}
        fundo="azul"
        dica={premissa("EBITDA gerencial")}
        variacao={linha(i.ebitda, anterior.ebitda)}
        detalhe={
          i.ebitda === null
            ? "Ainda sem cálculo: nenhuma conta foi paga neste mês. Aparece quando houver o primeiro pagamento."
            : "Líquido menos as contas pagas no mês"
        }
      />

      <CartaoDeIndicador
        rotulo="Margem líquida"
        valor={i.margemLiquida?.texto ?? "—"}
        Icone={Scale}
        fundo="rosa"
        dica={premissa("Margem líquida")}
        barra={i.margemLiquida ? { fracao: i.margemLiquida.fracao, rotulo: "EBITDA sobre o líquido" } : undefined}
        detalhe={
          i.margemLiquida === null
            ? "Ainda sem cálculo: depende do EBITDA, que precisa de contas pagas no mês."
            : anterior.margemLiquida
              ? `Em ${contra}: ${anterior.margemLiquida.texto}`
              : "Sem base de comparação no mês anterior."
        }
      />

      <CartaoDeIndicador
        rotulo="Ponto de equilíbrio"
        valor={reais(i.pontoDeEquilibrio)}
        Icone={Gauge}
        fundo="amarelo"
        dica={premissa("Ponto de equilíbrio")}
        barra={
          cobertura === null
            ? undefined
            : {
                fracao: cobertura,
                rotulo:
                  cobertura >= 1
                    ? "A receita do mês ainda não cobre as despesas fixas"
                    : `${emPorcento(cobertura)} da receita operacional cobre as despesas fixas`,
              }
        }
        detalhe={
          i.pontoDeEquilibrio === null
            ? "Ainda sem cálculo: precisa de margem de contribuição positiva e de despesas fixas pagas neste mês."
            : "Receita operacional necessária para cobrir as despesas fixas do mês"
        }
      />

      <CartaoDeIndicador
        rotulo="Ticket médio"
        valor={reais(i.ticketMedio)}
        Icone={Ticket}
        fundo="oliva"
        dica="Faturamento líquido dividido pelo número de procedimentos do mês."
        variacao={linha(i.ticketMedio, anterior.ticketMedio)}
        detalhe={`${i.procedimentos.toLocaleString("pt-BR")} procedimentos no mês`}
      />

      <CartaoDeIndicador
        rotulo="Glosas"
        valor={i.taxaDeGlosa?.texto ?? "—"}
        Icone={Percent}
        fundo="azul"
        dica="Glosa sobre o faturamento bruto do mês. O valor glosado aparece abaixo."
        barra={i.taxaDeGlosa ? { fracao: i.taxaDeGlosa.fracao, rotulo: "Participação no bruto" } : undefined}
        variacao={linha(i.glosa, anterior.glosa, "negativa")}
        detalhe={`${reais(i.glosa)} glosados no mês`}
      />

      <CartaoDeIndicador
        rotulo="Prazo médio de recebimento"
        valor={i.pmrDias === null ? "—" : `${i.pmrDias} dias`}
        Icone={Clock}
        fundo="rosa"
        dica={premissa("Prazo médio de recebimento")}
        detalhe={
          i.pmrDias === null
            ? "Sem recebimentos baixados no mês."
            : anterior.pmrDias === null
              ? "Sem base de comparação no mês anterior."
              : `Em ${contra}: ${anterior.pmrDias} dias`
        }
      />

      <CartaoDeIndicador
        rotulo="Produtividade"
        valor={
          i.produtividade.procedimentosPorProfissional === null
            ? "—"
            : `${i.produtividade.procedimentosPorProfissional} proc./prof.`
        }
        Icone={Users}
        fundo="oliva"
        dica="Procedimentos do mês divididos pelos profissionais que produziram no mês (linha de profissional da receita)."
        detalhe={
          i.produtividade.profissionais === null
            ? "Sem profissional identificado no mês."
            : `${i.produtividade.profissionais} profissionais ativos`
        }
      />

      <CartaoDeIndicador
        rotulo="Taxa de ocupação"
        valor="—"
        Icone={Activity}
        fundo="amarelo"
        dica="Depende da agenda de atendimentos, que o Hub ainda não recebe. A tela mostra o vazio em vez de estimar."
        semFonte
        detalhe="Ainda não disponível: o Hub não recebe a agenda de atendimentos, então não mede o tempo ocupado de cada profissional."
      />
    </div>
  );
}
