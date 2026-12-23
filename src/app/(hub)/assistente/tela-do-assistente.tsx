"use client";

import { SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConversaDoAssistente } from "@/components/assistente/conversa-do-assistente";
import { useAssistente } from "@/components/assistente/provedor-do-assistente";

/**
 * O assistente em tela cheia (issue 43): a mesma conversa do painel lateral, com mais espaço para os cartões. A altura
 * desconta o topo do Hub para a caixa de pergunta ficar sempre à vista.
 */
export function TelaDoAssistente({ nome }: { nome: string | null }) {
  const { novaConversa } = useAssistente();
  return (
    <div className="flex h-[calc(100svh-3.5rem)] min-w-0 flex-col">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 pt-2">
        <h1 className="text-2xl font-semibold">Assistente</h1>
        <Button variant="outline" size="sm" onClick={novaConversa}>
          <SquarePen aria-hidden />
          Nova conversa
        </Button>
      </div>
      <ConversaDoAssistente nome={nome} variante="pagina" />
    </div>
  );
}
