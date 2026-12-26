"use client";

import { catchError, type ErrorInfo } from "next/error";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * O aviso no lugar de um bloco do Dashboard que não carregou. Uma leitura lenta ou com erro derruba só o bloco dela, não
 * a tela inteira (23/12/2026: a DRE passou do limite de 8 s do banco e a página toda virou erro). Em produção a mensagem
 * do servidor não chega ao navegador, então o texto é fixo; o código ajuda a achar o erro no log da Vercel.
 */
function Aviso({ titulo }: { titulo: string }, { error, retry }: ErrorInfo) {
  const codigo = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-[1.25rem] bg-card p-4 sm:p-[1.125rem]">
      <div className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="text-sm font-medium">Não deu para carregar {titulo} agora.</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            O banco demorou para responder. O resto da tela não depende deste bloco.
            {codigo && <span className="tabular-nums"> Código {codigo}.</span>}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={() => retry()}>
        <RotateCw aria-hidden />
        Tentar de novo
      </Button>
    </div>
  );
}

export const FalhaDoBloco = catchError(Aviso);
