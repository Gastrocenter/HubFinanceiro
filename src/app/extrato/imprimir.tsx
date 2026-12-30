"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * O PDF sai do "Salvar como PDF" do navegador: sem biblioteca nova (issue 49). Com `automatico` (o botão PDF da tela de
 * repasses), a janela de impressão abre sozinha quando a página carrega.
 */
export function Imprimir({ automatico = false }: { automatico?: boolean }) {
  useEffect(() => {
    if (automatico) window.print();
  }, [automatico]);
  return (
    <Button variant="outline" onClick={() => window.print()} className="print:hidden">
      Imprimir ou salvar PDF
    </Button>
  );
}
