import { mesesAte, montarEntradasESaidas } from "@/contas/entradas-e-saidas";
import { arredondarParaCentavos, centavosParaDesenho as centavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { mesDe, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerRealizadoPorMes } from "./dados";
import { GraficoDeEntradasESaidas, type MesDoGrafico } from "./grafico-de-entradas-e-saidas";

/** Doze meses: o que a sincronização guarda. */
const MESES = 12;

/**
 * Entradas × saídas realizadas nos últimos 12 meses (issue 17), com as exclusões do resultado. Soma exata no banco; o
 * gráfico recebe centavos só para desenhar, e todo texto sai da soma exata.
 */
export async function EntradasESaidas({ selecao, hoje }: { selecao: Selecao; hoje: string }) {
  const ate = mesDe(hoje);
  const meses = mesesAte(ate, MESES);
  const pontos = montarEntradasESaidas(await lerRealizadoPorMes(selecao.aba, meses[0], ate), meses);
  const dados: MesDoGrafico[] = pontos.map((p, i) => {
    const anterior = pontos[i - 1];
    const v = variacao(arredondarParaCentavos(p.resultado), anterior ? arredondarParaCentavos(anterior.resultado) : null);
    return {
      mes: p.mes,
      rotulo: rotuloDoMes(p.mes),
      entradas: centavos(p.entradas),
      saidas: centavos(p.saidas),
      entradasStella: centavos(p.porUnidade.stella.entradas),
      entradasSabin: centavos(p.porUnidade.sabin.entradas),
      entradasOutras: centavos(p.porUnidade.caixa.entradas),
      saidasStella: centavos(p.porUnidade.stella.saidas),
      saidasSabin: centavos(p.porUnidade.sabin.saidas),
      saidasOutras: centavos(p.porUnidade.caixa.saidas),
      texto: {
        entradas: formatarReais(p.entradas),
        saidas: formatarReais(p.saidas),
        resultado: formatarReais(p.resultado),
        variacao: v.sentido === null ? null : `${v.percentual} (${v.diferenca}) vs ${anterior ? rotuloDoMes(anterior.mes) : ""}`,
      },
      escolhido: p.mes === selecao.mes,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Entradas × saídas por mês</CardTitle>
        <CardDescription>
          Recebido e pago nos últimos {MESES} meses, sem transferências, transição de sistema, caixa, investimento e
          retirada. Clique num mês para ver o resultado dele.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GraficoDeEntradasESaidas dados={dados} hoje={hoje} porUnidadePossivel={selecao.aba === "todas"} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabela</summary>
          <div className="mt-3 overflow-x-auto rounded-2xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mês</TableHead>
                  <TableHead className="text-right">Entradas</TableHead>
                  <TableHead className="text-right">Saídas</TableHead>
                  <TableHead className="text-right">Resultado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dados.map((d) => (
                  <TableRow key={d.mes}>
                    <TableCell>{d.rotulo}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.texto.entradas}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.texto.saidas}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.texto.resultado}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
