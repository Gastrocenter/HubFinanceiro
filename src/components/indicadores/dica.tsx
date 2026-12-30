"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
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
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Como calculamos ${rotulo}`}
            className="size-5 text-muted-foreground/70 hover:bg-transparent"
          >
            <Info className="size-3.5" aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-72 text-pretty leading-relaxed">{texto}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
