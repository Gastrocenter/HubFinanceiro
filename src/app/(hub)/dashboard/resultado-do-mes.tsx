import { ArrowDownLeft, ArrowUpRight, CalendarClock, Wallet } from "lucide-react";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import type { ValorExato } from "@/dominio/valor";
import type { Resultado } from "@/contas/resultado";
import { totaisDoMes } from "@/painel/dashboard";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Skeleton } from "@/components/ui/skeleton";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { lerResultado, mesCorrente } from "./dados";

type Comparacao = { comparado: Resultado | null; contra: string; aviso: string | undefined };

export function ResultadoCarregando() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-40 rounded-[20px]" />
      ))}
    </div>
  );
}

/**
 * O topo do painel (issue 16, no formato do dashboard do finora): resultado realizado, receitas e despesas do mês e o
 * resultado previsto, na aba escolhida e contra o mês de comparação. Receitas e despesas do mês = o já efetivado mais o
 * que ainda vence nele; o vencido em aberto fica na caixa "Atenção". Transferência, transição de sistema e caixa ficam
 * fora; investimento e retirada, abaixo da linha.
 */
export async function ResultadoDoMes({ selecao }: { selecao: Selecao }) {
  const [r, comparado] = await Promise.all([lerResultado(selecao.mes, selecao.aba), lerResultado(selecao.comparar, selecao.aba)]);
  const c: Comparacao = {
    comparado: comparado.contas === 0 ? null : comparado,
    contra: rotuloDoMes(selecao.comparar),
    aviso: avisoDoMes(selecao.mes, mesCorrente()),
  };
  const doMes = totaisDoMes(r);
  const doComparado = c.comparado ? totaisDoMes(c.comparado) : null;

  const linha = (
    atual: ValorExato,
    anterior: ValorExato | null,
    opcoes: { polaridade?: "positiva" | "negativa"; superficie?: "tile" | "escuro" } = {},
  ) => (
    <LinhaDeVariacao
      v={variacao(arredondarParaCentavos(atual), anterior === null ? null : arredondarParaCentavos(anterior))}
      contra={c.contra}
      aviso={c.aviso}
      polaridade={opcoes.polaridade}
      superficie={opcoes.superficie}
    />
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes
          fundo="escuro"
          titulo="Resultado realizado"
          Icone={Wallet}
          valor={formatarReais(r.realizado)}
          variacao={linha(r.realizado, c.comparado?.realizado ?? null, { superficie: "escuro" })}
        >
          Recebido menos pago em {rotuloDoMes(selecao.mes)}
        </BlocoDoMes>
        <BlocoDoMes
          fundo="rosa"
          titulo="Receitas do mês"
          Icone={ArrowDownLeft}
          valor={formatarReais(doMes.receitas)}
          variacao={linha(doMes.receitas, doComparado?.receitas ?? null)}
        >
          {formatarReais(r.recebido)} já recebidos
        </BlocoDoMes>
        <BlocoDoMes
          fundo="azul"
          titulo="Despesas do mês"
          Icone={ArrowUpRight}
          valor={formatarReais(doMes.despesas)}
          variacao={linha(doMes.despesas, doComparado?.despesas ?? null, { polaridade: "negativa" })}
        >
          {formatarReais(r.pago)} já pagos
        </BlocoDoMes>
        <BlocoDoMes
          fundo="amarelo"
          titulo="Resultado previsto"
          Icone={CalendarClock}
          valor={formatarReais(r.previsto)}
          variacao={linha(r.previsto, c.comparado?.previsto ?? null)}
        >
          Realizado + {formatarReais(r.aReceber)} a receber − {formatarReais(r.aPagar)} a pagar até o fim do mês
        </BlocoDoMes>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {r.contas} contas em {ROTULO_DA_ABA[selecao.aba]}: pagas ou recebidas em {rotuloDoMes(selecao.mes)}, a vencer nele
        ou vencidas até ele.
      </p>
      {r.fora.length > 0 && (
        <details className="mt-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer hover:text-foreground">Fora do resultado</summary>
          <ul className="mt-2 flex flex-col gap-1 tabular-nums">
            {r.fora.map((f) => (
              <li key={f.motivo}>
                {f.motivo}: recebido {formatarReais(f.recebido)}, pago {formatarReais(f.pago)}, em aberto {formatarReais(f.emAberto)}
                {f.abaixoDaLinha && " (abaixo da linha)"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
