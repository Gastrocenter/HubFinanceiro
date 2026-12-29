"use client";

import { use } from "react";
import { cn } from "cn";
import type { AvisoDoMenu } from "@/dominio/avisos-do-menu";

export type Avisos = Promise<Record<string, AvisoDoMenu>>;

/** Quantas coisas esperam alguém na tela (`avisosDoMenu`). Fica dentro de um `Suspense`: o número chega depois do nome. */
export function ContadorDeAviso({ avisos, href, className }: { avisos: Avisos; href: string; className?: string }) {
  const aviso = use(avisos)[href];
  if (!aviso) return null;
  return (
    <span
      title={aviso.descricao}
      className={cn("ml-auto shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] leading-none font-semibold tabular-nums", className)}
    >
      <span aria-hidden>{aviso.texto}</span>
      <span className="sr-only">, {aviso.descricao}</span>
    </span>
  );
}
