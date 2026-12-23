"use client";

import { BrainIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Streamdown } from "streamdown/core";
import { Shimmer } from "./shimmer";

/**
 * O raciocínio do modelo, recolhido (AI Elements, adaptado). Modelos abertos pensam antes de responder; quem quiser
 * ver como ele chegou à resposta abre. Sem cronômetro: o original media a duração com estado dentro de efeito.
 */
export function Raciocinio({ texto, pensando }: { texto: string; pensando: boolean }) {
  return (
    <Collapsible className="not-prose group/raciocinio">
      <CollapsibleTrigger className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <BrainIcon className="size-4" aria-hidden />
        {pensando ? <Shimmer duration={1}>Pensando…</Shimmer> : <span>Ver raciocínio</span>}
        <ChevronDownIcon className="size-4 transition-transform group-data-[state=open]/raciocinio:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent
        className={cn(
          "mt-2 border-l-2 pl-3 text-xs text-muted-foreground",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        )}
      >
        <Streamdown>{texto}</Streamdown>
      </CollapsibleContent>
    </Collapsible>
  );
}
