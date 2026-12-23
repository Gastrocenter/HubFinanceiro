"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Maximize2, SquarePen, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConversaDoAssistente } from "./conversa-do-assistente";
import { useAssistente } from "./provedor-do-assistente";

/**
 * O assistente num painel à direita, aberto de qualquer tela pelo ícone do topo ou por ⌘J / Ctrl+J (issue 43).
 *
 * O painel não é modal: a tela continua usável atrás dele e um link da resposta navega sem fechá-lo. Só o X, o Esc ou
 * o atalho fecham. Na própria página /assistente o ícone some, porque a conversa já está na tela.
 */
export function PainelDoAssistente({ nome }: { nome: string | null }) {
  const { aberto, abrir, novaConversa } = useAssistente();
  const naPagina = usePathname() === "/assistente";

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "j" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        abrir(!aberto);
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, abrir]);

  if (naPagina) return null;

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => abrir(!aberto)}
            aria-label="Assistente"
            aria-expanded={aberto}
            aria-keyshortcuts="Meta+J Control+J"
            className="-ml-2 grid size-9 place-items-center rounded-full text-foreground outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-brand-300 aria-expanded:bg-card"
          >
            <Sparkles className="size-4" aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent>Assistente · ⌘J</TooltipContent>
      </Tooltip>

      <Sheet open={aberto} onOpenChange={abrir} modal={false}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full gap-0 p-0 data-[side=right]:sm:max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => {
            // O foco vai para a caixa de pergunta, não para o primeiro botão do cabeçalho.
            e.preventDefault();
            document.getElementById("pergunta-ao-assistente")?.focus();
          }}
        >
          <header className="flex items-center gap-2 border-b px-4 py-3">
            <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-sm">Assistente</SheetTitle>
              <SheetDescription className="sr-only">
                Perguntas sobre contas, repasses, receita e pendências, respondidas com os dados das telas do Hub.
              </SheetDescription>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" onClick={novaConversa} aria-label="Nova conversa">
                  <SquarePen aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" asChild>
                  <Link href="/assistente" onClick={() => abrir(false)} aria-label="Abrir em tela cheia">
                    <Maximize2 aria-hidden />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Tela cheia</TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="icon-sm" onClick={() => abrir(false)} aria-label="Fechar o assistente">
              <X aria-hidden />
            </Button>
          </header>
          <ConversaDoAssistente nome={nome} variante="painel" />
        </SheetContent>
      </Sheet>
    </>
  );
}
