import Link from "next/link";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import type { Regime } from "@/dre/dre";

const OPCOES: { valor: Regime; rotulo: string }[] = [
  { valor: "caixa", rotulo: "Caixa" },
  { valor: "competencia", rotulo: "Competência" },
];

/**
 * Caixa ou competência, como links (issue 50): o regime fica no endereço (`?regime=competencia`; o caixa é o padrão e
 * não aparece). Serve ao DRE e ao Dashboard. `limpar` são os parâmetros que deixam de valer ao trocar (o detalhe aberto).
 */
export function SeletorDeRegime({
  regime,
  caminho,
  query,
  limpar = [],
  rotulo,
}: {
  regime: Regime;
  caminho: string;
  query: string;
  limpar?: readonly string[];
  rotulo: string;
}) {
  return (
    <nav aria-label={rotulo} className="inline-flex rounded-lg border bg-card p-0.5">
      {OPCOES.map((o) => (
        <Link
          key={o.valor}
          href={comQuery(
            caminho,
            trocarParametros(query, { regime: o.valor === "caixa" ? null : o.valor, ...Object.fromEntries(limpar.map((p) => [p, null])) }),
          )}
          aria-current={o.valor === regime ? "true" : undefined}
          scroll={false}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            o.valor === regime ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.rotulo}
        </Link>
      ))}
    </nav>
  );
}
