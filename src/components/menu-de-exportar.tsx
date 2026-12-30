"use client";

import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Mais de um jeito de levar a tela para fora: um botão só, e a escolha no menu. Com um arquivo só, use `BotaoDeExportar`. */
export function MenuDeExportar({ arquivos, imprimir = false }: { arquivos: { rotulo: string; href: string }[]; imprimir?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Download data-icon="inline-start" aria-hidden />
          Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {arquivos.map((a) => (
          <DropdownMenuItem key={a.href} asChild>
            <a href={a.href} download>
              <Download aria-hidden />
              {a.rotulo}
            </a>
          </DropdownMenuItem>
        ))}
        {imprimir && (
          // Depois de o menu fechar: aberto, ele sairia na impressão.
          <DropdownMenuItem onSelect={() => setTimeout(() => window.print(), 200)}>
            <Printer aria-hidden />
            Imprimir ou salvar em PDF
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
