"use client";

import { useEffect } from "react";

/**
 * O PDF sai do "Salvar como PDF" do navegador: sem biblioteca nova (issue 49). Com `automatico` (o botão PDF da tela de
 * repasses), a janela de impressão abre sozinha quando a página carrega.
 */
export function Imprimir({ automatico = false }: { automatico?: boolean }) {
  useEffect(() => {
    if (automatico) window.print();
  }, [automatico]);
  return (
    <button type="button" onClick={() => window.print()} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted print:hidden">
      Imprimir ou salvar PDF
    </button>
  );
}
