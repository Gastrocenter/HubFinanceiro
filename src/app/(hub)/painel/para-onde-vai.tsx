import Link from "next/link";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { despesasDoMes } from "@/contas/cascata";
import { SLUG_SEM_CATEGORIA } from "@/contas/categorias";
import { lerRealizadoPorCategoria, lerResultado, mesCorrente } from "./dados";
import { linkDoRealizado } from "./links";

/**
 * "Para onde vai o dinheiro" (issue 17): as categorias de despesa paga no mês e na aba, da maior para a menor, com as
 * exclusões do resultado (sem Investimento e Retirada, que ficam abaixo da linha). "Sem categoria" é uma barra como as
 * outras. A soma das barras é o "pago" do resultado realizado. Cada barra abre Contas a pagar filtrada por ela.
 */
export async function ParaOndeVai({ selecao, hoje }: { selecao: Selecao; hoje: string }) {
  const [doMes, doComparado, resultado] = await Promise.all([
    lerRealizadoPorCategoria(selecao.mes, selecao.aba),
    lerRealizadoPorCategoria(selecao.comparar, selecao.aba),
    lerResultado(selecao.mes, selecao.aba),
  ]);
  const categorias = despesasDoMes(doMes);
  const comparadas = new Map(despesasDoMes(doComparado).map((l) => [l.categoriaSlug, l.total]));
  const maior = categorias[0] ? arredondarParaCentavos(categorias[0].total) : 0n;
  const aviso = avisoDoMes(selecao.mes, mesCorrente());

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Para onde vai o dinheiro</CardTitle>
        <CardDescription>
          Despesas pagas em {rotuloDoMes(selecao.mes)}
          {/* O total é o pago do resultado, somado no banco: as barras somam exatamente isto. */}
          {categorias.length > 0 && <> · {formatarReais(resultado.pago)} no total</>}. Clique numa
          categoria para ver as contas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {categorias.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma despesa paga neste mês.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {categorias.map((c) => {
              const centavos = arredondarParaCentavos(c.total);
              // Só geometria: a largura da barra em milésimos da maior (exceção em CODING_STANDARDS).
              const largura = maior > 0n ? Number((centavos * 1000n) / maior) / 10 : 0;
              const comparado = comparadas.get(c.categoriaSlug);
              const v = variacao(centavos, comparado === undefined ? null : arredondarParaCentavos(comparado));
              return (
                <li key={c.categoriaSlug}>
                  <Link
                    href={linkDoRealizado("pagar", selecao, [c.categoriaSlug], hoje)}
                    className="group block rounded-lg p-1 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">{c.categoria}</span>
                      <span className="tabular-nums">{formatarReais(c.total)}</span>
                    </span>
                    <span className="mt-1 block h-2 rounded-full bg-muted" aria-hidden>
                      <span
                        className={`block h-2 rounded-full ${c.categoriaSlug === SLUG_SEM_CATEGORIA ? "bg-warning" : "bg-chart-2"}`}
                        style={{ width: `${Math.max(largura, 0.5)}%` }}
                      />
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {c.contas} {c.contas === 1 ? "conta" : "contas"}
                      {/* No que é despesa, subir é piorar. */}
                      <LinhaDeVariacao v={v} contra={rotuloDoMes(selecao.comparar)} aviso={aviso} polaridade="negativa" superficie="cartao" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
