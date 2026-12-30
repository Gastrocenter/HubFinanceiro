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
    <nav aria-label={rotulo} className="inline-flex h-9 items-center rounded-full bg-muted p-1">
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
            "rounded-full px-3 py-1 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            o.valor === regime ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.rotulo}
        </Link>
      ))}
    </nav>
  );
}
