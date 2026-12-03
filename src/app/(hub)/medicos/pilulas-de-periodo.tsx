import Link from "next/link";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { PERIODOS, ROTULO_DO_PERIODO, type Periodo } from "@/medicos/ranking";

/** Mês, 3 meses ou 12 meses, terminando no mês escolhido (issue 35). Troca só o período no endereço. */
export function PilulasDePeriodo({ caminho, query, periodo }: { caminho: string; query: string; periodo: Periodo }) {
  return (
    <nav aria-label="Período" className="flex flex-wrap gap-1.5">
      {PERIODOS.map((p) => (
        <Link
          key={p}
          href={comQuery(caminho, trocarParametros(query, { periodo: p === "mes" ? null : p }))}
          aria-current={p === periodo ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-1.5 text-xs font-semibold",
            p === periodo ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
          )}
        >
          {ROTULO_DO_PERIODO[p]}
        </Link>
      ))}
    </nav>
  );
}
