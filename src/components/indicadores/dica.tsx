"use client";

import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * O "como calculamos" de cada indicador. Fica colado no rótulo: quem desconfia do número abre a conta ali mesmo,
 * em vez de procurar num rodapé.
 */
export function Dica({ texto, rotulo }: { texto: string; rotulo: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Como calculamos ${rotulo}`}
            className="rounded-full text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Info className="size-3.5" aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-72 text-pretty leading-relaxed">{texto}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
