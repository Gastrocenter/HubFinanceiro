"use client";

/** O PDF sai do "Salvar como PDF" do navegador: sem biblioteca nova (issue 49). */
export function Imprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted print:hidden">
      Imprimir ou salvar PDF
    </button>
  );
}
