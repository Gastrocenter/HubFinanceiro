"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { ContadorDeAviso, type Avisos } from "@/components/contador-de-aviso";
import { iconeDe } from "@/components/icones-do-menu";
import { itemAtivo, type SecaoDeConfiguracoes } from "@/dominio/menu";

/**
 * O menu das telas de Configurações: coluna à esquerda na tela larga, faixa que rola de lado nas outras. A visão geral já
 * é a lista de tudo, então lá ele não aparece.
 */
export function MenuDeConfiguracoes({ secoes, avisos }: { secoes: SecaoDeConfiguracoes[]; avisos: Avisos }) {
  const pathname = usePathname();
  if (pathname === "/configuracoes") return null;
  const ativo = itemAtivo(pathname, secoes.flatMap((s) => s.itens.map((i) => i.href)));
  return (
    <nav
      aria-label="Configurações"
      className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3 pb-1 sm:px-6 xl:w-60 xl:flex-col xl:gap-5 xl:overflow-visible xl:pt-6 xl:pr-0 xl:pl-8 print:hidden"
    >
      {secoes.map((s) => (
        <div key={s.titulo} role="group" aria-label={s.titulo} className="flex shrink-0 gap-1.5 xl:flex-col xl:gap-0.5">
          <span className="hidden px-3 pb-1 text-xs font-medium text-muted-foreground xl:block" aria-hidden>
            {s.titulo}
          </span>
          {s.itens.map((i) => {
            const Icone = iconeDe(i.href);
            const marcado = i.href === ativo;
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={marcado ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  marcado ? "bg-primary font-medium text-primary-foreground" : "bg-card hover:bg-secondary xl:bg-transparent xl:hover:bg-card",
                )}
              >
                {Icone && <Icone className="size-4 shrink-0" aria-hidden />}
                {i.rotulo}
                <Suspense fallback={null}>
                  <ContadorDeAviso avisos={avisos} href={i.href} className={marcado ? "bg-primary-foreground/20" : "bg-secondary text-secondary-foreground"} />
                </Suspense>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
