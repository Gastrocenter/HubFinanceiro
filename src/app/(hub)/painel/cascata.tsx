import { CORTE_DE_OUTRAS, montarCascata } from "@/contas/cascata";
import { centavosParaDesenho as centavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { lerRealizadoPorCategoria } from "./dados";
import { GraficoDeCascata, type DegrauDoGrafico } from "./grafico-de-cascata";
import { linkDoRealizado } from "./links";

/**
 * Cascata do mês e da aba (issue 18): entradas → − despesas por categoria → = resultado operacional (o realizado da
 * issue 16) → − Investimento → − Retirada → = sobra de caixa. Degraus calculados em `montarCascata` (puro, testado).
 */
export async function Cascata({ selecao, hoje }: { selecao: Selecao; hoje: string }) {
  const { degraus, operacional, sobra } = montarCascata(await lerRealizadoPorCategoria(selecao.mes, selecao.aba), {
    corte: CORTE_DE_OUTRAS,
  });
  const dados: DegrauDoGrafico[] = degraus.map((d, i) => {
    const [de, ate] = [centavos(d.de), centavos(d.ate)];
    return {
      chave: `${i}:${d.rotulo}`,
      rotulo: d.rotulo,
      tipo: d.tipo,
      faixa: [Math.min(de, ate), Math.max(de, ate)],
      texto: formatarReais(d.valor),
      // Só as saídas abrem as contas: a página de contas a receber não tira transferências nem a transição de sistema,
      // e o total dela não bateria com o degrau de entradas.
      href: d.tipo === "saida" ? linkDoRealizado("pagar", selecao, d.categorias, hoje) : null,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Do que entrou ao que sobrou</CardTitle>
        <CardDescription>
          {rotuloDoMes(selecao.mes)}: resultado operacional de {formatarReais(operacional)} e sobra de caixa de{" "}
          {formatarReais(sobra)}, depois de investimento e retirada. Despesas abaixo de {formatarReais(CORTE_DE_OUTRAS)} ficam
          em &quot;Outras&quot;. Clique num degrau para ver as contas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GraficoDeCascata degraus={dados} />
      </CardContent>
    </Card>
  );
}
