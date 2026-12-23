import Link from "next/link";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { despesasDoMes } from "@/contas/cascata";
import { SLUG_SEM_CATEGORIA } from "@/contas/categorias";
import { despesasComOutras } from "@/painel/dashboard";
import { LinkDaTela, Superficie } from "./bloco";
import { lerRealizadoPorCategoria, lerResultado, mesCorrente } from "./dados";
import { linkDoRealizado } from "./links";

/**
 * Despesas por categoria (issue 17, redesenho de 23/12/2026): as maiores categorias de despesa paga no mês e na aba,
 * com as exclusões do resultado (sem Investimento e Retirada, que ficam abaixo da linha), e o resto em "Outras". Barra
 * num tom só, o rosa de saída; "Sem categoria" em amarelo de aviso. As linhas somam o "pago" do resultado realizado;
 * cada uma abre Contas a pagar filtrada por ela.
 */
export async function ParaOndeVai({ selecao, hoje, limite = 5 }: { selecao: Selecao; hoje: string; limite?: number }) {
  const [doMes, doComparado, resultado] = await Promise.all([
    lerRealizadoPorCategoria(selecao.mes, selecao.aba),
    lerRealizadoPorCategoria(selecao.comparar, selecao.aba),
    lerResultado(selecao.mes, selecao.aba),
  ]);
  const todas = despesasDoMes(doMes);
  const { maiores: categorias, outras } = despesasComOutras(todas, limite);
  const comparadas = new Map(despesasDoMes(doComparado).map((l) => [l.categoriaSlug, l.total]));
  const maior = categorias[0] ? arredondarParaCentavos(categorias[0].total) : 0n;
  const aviso = avisoDoMes(selecao.mes, mesCorrente());

  return (
    <Superficie className="flex h-full flex-col gap-4">
      <p className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
        Pago em {rotuloDoMes(selecao.mes)}
        {/* O total é o pago do resultado, somado no banco: as linhas somam exatamente isto. */}
        <span className="text-base font-semibold text-foreground tabular-nums">{formatarReais(resultado.pago)}</span>
      </p>
      <div>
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
        {outras && (
          <p className="mt-3 flex items-baseline justify-between gap-3 border-t px-1 pt-3 text-sm text-muted-foreground">
            <span>
              Outras {outras.categorias} {outras.categorias === 1 ? "categoria" : "categorias"} · {outras.contas}{" "}
              {outras.contas === 1 ? "conta" : "contas"}
            </span>
            <span className="tabular-nums">{formatarReais(outras.total)}</span>
          </p>
        )}
      </div>
      <LinkDaTela href={linkDoRealizado("pagar", selecao, [], hoje)} className="mt-auto self-start">
        {todas.length > 0 ? `Ver as ${todas.length} categorias em Contas a pagar` : "Abrir Contas a pagar"}
      </LinkDaTela>
    </Superficie>
  );
}
