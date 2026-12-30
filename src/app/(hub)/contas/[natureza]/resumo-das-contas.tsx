"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export type MetricaDoResumo = { rotulo: string; valor: string };

/**
 * O resumo do que está na tabela (30/12/2026): dados do período e os totais de contas, em aberto, vencido e pago ou
 * recebido. Fica visível por padrão e o botão esconde ou mostra o quadro, sem sair da tela.
 */
export function ResumoDasContas({ periodo, metricas }: { periodo: string; metricas: MetricaDoResumo[] }) {
  const [aberto, setAberto] = useState(true);
  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="rounded-[20px] bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-medium">Resumo</h2>
          <p className="text-sm text-muted-foreground tabular-nums">{periodo}</p>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground">
            {aberto ? "Ocultar resumo" : "Mostrar resumo"}
            <ChevronDown
              data-icon="inline-end"
              aria-hidden
              className={cn("transition-transform", aberto && "rotate-180")}
            />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <dl
          aria-live="polite"
          className={cn(
            "mt-4 grid gap-3",
            metricas.length > 2 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2",
          )}
        >
          {metricas.map((m) => (
            <div key={m.rotulo} className="rounded-xl bg-muted/60 px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">{m.rotulo}</dt>
              <dd className="mt-0.5 font-heading text-lg leading-tight font-semibold tracking-tight tabular-nums">
                {m.valor}
              </dd>
            </div>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  );
}
