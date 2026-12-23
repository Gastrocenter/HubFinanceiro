import Link from "next/link";
import { montarEntradasESaidas } from "@/contas/entradas-e-saidas";
import { arredondarParaCentavos, centavosParaDesenho as centavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, mesDe, type Selecao } from "@/dominio/selecao";
import { janelaDoGrafico } from "@/painel/dashboard";
import { variacao } from "@/dominio/variacao";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Superficie } from "./bloco";
import { lerRealizadoPorMes, lerResultado } from "./dados";
import { linkDoAbertoNoMes, linkDoRealizado } from "./links";
import { GraficoDeEntradasESaidas, type MesDoGrafico } from "./grafico-de-entradas-e-saidas";

/** Doze meses: o que a sincronização guarda. */
const MESES = 12;

/**
 * Entradas × saídas (issue 17, redesenho de 23/12/2026): acima, o mês escolhido numa linha — recebido, a receber,
 * pago e a pagar, os mesmos números do resultado (`resultado_do_mes`) — e, abaixo, o realizado dos 12 meses que
 * terminam no mês escolhido. Soma exata no banco; o gráfico recebe centavos só para desenhar.
 */
export async function EntradasESaidas({ selecao, hoje }: { selecao: Selecao; hoje: string }) {
  const meses = janelaDoGrafico(selecao.mes, mesDe(hoje), MESES);
  const [linhas, resultado] = await Promise.all([
    lerRealizadoPorMes(selecao.aba, meses[0], meses[meses.length - 1]),
    lerResultado(selecao.mes, selecao.aba),
  ]);
  const pontos = montarEntradasESaidas(linhas, meses);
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

  const mes = rotuloDoMes(selecao.mes);
  const legenda = [
    { rotulo: "Recebido", valor: resultado.recebido, href: linkDoRealizado("receber", selecao, [], hoje), cor: "bg-chart-4" },
    { rotulo: "A receber", valor: resultado.aReceber, href: linkDoAbertoNoMes("receber", selecao, hoje), cor: "bg-chart-4/40" },
    { rotulo: "Pago", valor: resultado.pago, href: linkDoRealizado("pagar", selecao, [], hoje), cor: "bg-chart-2" },
    { rotulo: "A pagar", valor: resultado.aPagar, href: linkDoAbertoNoMes("pagar", selecao, hoje), cor: "bg-chart-2/40" },
  ];

  return (
    <Superficie className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-b pb-5 lg:grid-cols-4" aria-label={`Caixa de ${mes}`}>
        {legenda.map((l) => (
          <div key={l.rotulo} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={`size-2 rounded-full ${l.cor}`} aria-hidden />
              {l.rotulo} em {mes}
            </dt>
            <dd className="mt-1">
              <Link href={l.href} className="text-lg font-semibold tabular-nums underline-offset-4 hover:underline">
                {formatarReais(l.valor)}
              </Link>
            </dd>
          </div>
        ))}
      </dl>
      <div className="-mt-2 text-xs text-muted-foreground">
        <p>
          {resultado.contas} contas em {ROTULO_DA_ABA[selecao.aba]}: pagas ou recebidas em {mes}, a vencer nele ou
          vencidas até ele.
        </p>
        {resultado.fora.length > 0 && (
          <details className="mt-1">
            <summary className="cursor-pointer hover:text-foreground">Fora do resultado</summary>
            <ul className="mt-2 flex flex-col gap-1 tabular-nums">
              {resultado.fora.map((f) => (
                <li key={f.motivo}>
                  {f.motivo}: recebido {formatarReais(f.recebido)}, pago {formatarReais(f.pago)}, em aberto{" "}
                  {formatarReais(f.emAberto)}
                  {f.abaixoDaLinha && " (abaixo da linha)"}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div>
        <p className="mb-3 text-sm text-muted-foreground">
          Recebido e pago por mês, até {mes}, sem transferências, transição de sistema, caixa, investimento e retirada.
          Clique num mês para abri-lo.
        </p>
        <GraficoDeEntradasESaidas dados={dados} hoje={hoje} porUnidadePossivel={selecao.aba === "todas"} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabela</summary>
          <div className="mt-3 overflow-x-auto rounded-xl border">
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
      </div>
    </Superficie>
  );
}
