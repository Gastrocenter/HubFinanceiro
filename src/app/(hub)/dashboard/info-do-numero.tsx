"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * O "i" de um número do topo (26/12/2026): o cartão mostra só o número, e o de onde ele vem aparece ao passar o mouse
 * ou ao focar o botão pelo teclado.
 */
export function InfoDoNumero({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Sobre ${titulo}`}
            // Fica em cartões de várias cores: usa a cor do texto do cartão, sem fundo próprio.
            className="size-5 opacity-60 hover:bg-transparent hover:text-current hover:opacity-100 focus-visible:opacity-100"
          >
            <Info className="size-3.5" aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-72 flex-col items-start gap-1.5 py-2 text-pretty leading-relaxed">
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
