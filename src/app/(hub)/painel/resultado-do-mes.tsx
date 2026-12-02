import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import type { ValorExato } from "@/dominio/valor";
import type { Resultado } from "@/contas/resultado";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { lerResultado, mesCorrente } from "./dados";

type Comparacao = { comparado: Resultado | null; contra: string; aviso: string | undefined };

/**
 * A variação de um número do resultado contra o mesmo número do mês de comparação (`null` = sem contas lá). No
 * vencido, subir é piorar (`polaridade` negativa).
 */
function Variacao({
  atual,
  doComparado,
  c,
  polaridade,
}: {
  atual: ValorExato;
  doComparado: (r: Resultado) => ValorExato;
  c: Comparacao;
  polaridade?: "positiva" | "negativa";
}) {
  const v = variacao(arredondarParaCentavos(atual), c.comparado ? arredondarParaCentavos(doComparado(c.comparado)) : null);
  return <LinhaDeVariacao v={v} contra={c.contra} aviso={c.aviso} polaridade={polaridade} className="mt-2" />;
}

function Numero({ titulo, valor, fundo, children }: { titulo: string; valor: ValorExato; fundo: string; children: React.ReactNode }) {
  return (
    <Card className={`em-tile gap-0 ${fundo}`}>
      <CardHeader>
        <CardDescription className="font-medium text-foreground">{titulo}</CardDescription>
        <CardTitle className="font-heading text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{formatarReais(valor)}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">{children}</CardContent>
    </Card>
  );
}

export function ResultadoCarregando() {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 rounded-xl" />
      ))}
    </div>
  );
}

/**
 * Destaque do painel (issue 16): o resultado operacional do mês e da aba escolhidos, contra o mês de comparação.
 * Realizado = recebido − pago no mês; previsto = realizado + o que ainda vence no mês; o vencido em aberto fica à parte,
 * como risco. Transferência, transição de sistema e caixa ficam fora; investimento e retirada, abaixo da linha.
 */
export async function ResultadoDoMes({ selecao }: { selecao: Selecao }) {
  const [r, comparado] = await Promise.all([lerResultado(selecao.mes, selecao.aba), lerResultado(selecao.comparar, selecao.aba)]);
  const c: Comparacao = {
    comparado: comparado.contas === 0 ? null : comparado,
    contra: rotuloDoMes(selecao.comparar),
    aviso: avisoDoMes(selecao.mes, mesCorrente()),
  };

  return (
    <>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Numero fundo="bg-tile-pink" titulo="Resultado realizado" valor={r.realizado}>
          <Variacao atual={r.realizado} doComparado={(x) => x.realizado} c={c} />
          <p className="mt-2 tabular-nums">
            Recebido {formatarReais(r.recebido)} · pago {formatarReais(r.pago)}
          </p>
        </Numero>
        <Numero fundo="bg-tile-blue" titulo="Resultado previsto" valor={r.previsto}>
          <Variacao atual={r.previsto} doComparado={(x) => x.previsto} c={c} />
          <p className="mt-2 tabular-nums">
            Realizado + {formatarReais(r.aReceber)} a receber − {formatarReais(r.aPagar)} a pagar até o fim do mês
          </p>
        </Numero>
        <Card className="em-tile gap-0 bg-tile-yellow">
          <CardHeader>
            <CardDescription className="font-medium text-foreground">Vencido em aberto</CardDescription>
            <p className="text-xs text-muted-foreground">
              Venceu antes de hoje e segue em aberto, inclusive de meses anteriores. Fora do previsto: é o risco do mês.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {(
              [
                ["receber", "A receber", r.vencidoAReceber, (x: Resultado) => x.vencidoAReceber],
                ["pagar", "A pagar", r.vencidoAPagar, (x: Resultado) => x.vencidoAPagar],
              ] as const
            ).map(([natureza, rotulo, valor, doComparado]) => (
              <div key={natureza}>
                <p className="flex items-baseline justify-between gap-2">
                  <span className="text-muted-foreground">{rotulo}</span>
                  <span className="text-lg font-semibold tabular-nums">{formatarReais(valor)}</span>
                </p>
                <Variacao atual={valor} doComparado={doComparado} c={c} polaridade="negativa" />
              </div>
            ))}
          </CardContent>
        </Card>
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
