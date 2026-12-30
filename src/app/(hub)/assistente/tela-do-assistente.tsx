"use client";

import { SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConversaDoAssistente } from "@/components/assistente/conversa-do-assistente";
import { CabecalhoDaTela } from "@/components/tela";
import { useAssistente } from "@/components/assistente/provedor-do-assistente";

/**
 * O assistente em tela cheia (issue 43): a mesma conversa do painel lateral, com mais espaço para os cartões. A altura
 * desconta o topo do Hub para a caixa de pergunta ficar sempre à vista.
 */
export function TelaDoAssistente({ nome }: { nome: string | null }) {
  const { novaConversa } = useAssistente();
  return (
    <div className="flex h-[calc(100svh-3.5rem)] min-w-0 flex-col">
      <div className="mx-auto w-full max-w-3xl px-4 pt-2">
        <CabecalhoDaTela titulo="Assistente">
          <Button variant="outline" onClick={novaConversa}>
            <SquarePen data-icon="inline-start" aria-hidden />
            Nova conversa
          </Button>
        </CabecalhoDaTela>
      </div>
      <ConversaDoAssistente nome={nome} variante="pagina" />
    </div>
  );
}
