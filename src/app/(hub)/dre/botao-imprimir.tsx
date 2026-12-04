"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Imprime a tela; o CSS de impressão esconde o menu, a barra lateral e os controles. */
export function BotaoImprimir() {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer aria-hidden />
      Imprimir
    </Button>
  );
}
