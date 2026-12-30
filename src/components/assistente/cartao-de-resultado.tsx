"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CircleCheck, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { CartaoDoAssistente, LinhaDoCartao } from "@/dominio/resultado-do-assistente";

/** Quantas linhas aparecem antes do "mostrar mais": o painel é estreito. */
const LINHAS_VISIVEIS = 4;

function Linha({ linha }: { linha: LinhaDoCartao }) {
  const corpo = (
    <>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm">{linha.titulo}</span>
        {linha.detalhe && (
          <span className={cn("truncate text-xs text-muted-foreground", linha.alerta && "text-destructive")}>
            {linha.detalhe}
          </span>
        )}
      </span>
      {linha.valor && <span className="shrink-0 text-sm font-medium tabular-nums">{linha.valor}</span>}
    </>
  );
  const classe = "flex items-center justify-between gap-3 px-3 py-2";
  return linha.href ? (
    <Link href={linha.href} className={cn(classe, "outline-none hover:bg-muted/60 focus-visible:bg-muted/60")}>
      {corpo}
    </Link>
  ) : (
    <div className={classe}>{corpo}</div>
  );
}

/**
 * O resultado de uma ferramenta, com os números da própria leitura da tela (issue 43). O modelo resume em texto; o
 * detalhe fica aqui, onde não há como ele trocar um valor.
 */
export function CartaoDeResultado({ cartao }: { cartao: CartaoDoAssistente }) {
  const [todas, setTodas] = useState(false);
  const linhas = cartao.linhas ?? [];
  const visiveis = todas ? linhas : linhas.slice(0, LINHAS_VISIVEIS);
  const escondidas = linhas.length - visiveis.length;

  return (
    <section className="overflow-hidden rounded-xl border bg-card text-card-foreground" aria-label={cartao.titulo}>
      <header className="flex items-center justify-between gap-3 px-3 pt-2.5 pb-1">
        <h4 className="truncate text-xs font-medium text-muted-foreground">{cartao.titulo}</h4>
        {cartao.link && (
          <Link
            href={cartao.link.href}
            className="flex shrink-0 items-center gap-0.5 rounded text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {cartao.link.rotulo}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </header>

      {cartao.destaque && (
        <p className="flex items-baseline gap-2 px-3 pb-2">
          <span className="text-xl font-semibold tabular-nums">{cartao.destaque.valor}</span>
          <span className="text-xs text-muted-foreground">{cartao.destaque.rotulo}</span>
        </p>
      )}

      {cartao.metricas && cartao.metricas.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 pb-3">
          {cartao.metricas.map((m) => (
            <div key={m.rotulo} className="min-w-0">
              <dt className="truncate text-xs text-muted-foreground">{m.rotulo}</dt>
              <dd className="text-sm font-medium tabular-nums">{m.valor}</dd>
            </div>
          ))}
        </dl>
      )}

      {cartao.aviso && (
        <p
          className={cn(
            "flex items-start gap-2 px-3 pb-3 text-sm",
            cartao.aviso.tom === "alerta" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {cartao.aviso.tom === "alerta" ? (
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          {cartao.aviso.texto}
        </p>
      )}

      {visiveis.length > 0 && (
        <div className="divide-y border-t">
          {visiveis.map((linha) => (
            <Linha key={linha.chave} linha={linha} />
          ))}
        </div>
      )}

      {(escondidas > 0 || (cartao.restantes ?? 0) > 0) && (
        <footer className="flex items-center justify-between gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
          {escondidas > 0 ? (
            <Button variant="ghost" size="xs" className="-ml-2" onClick={() => setTodas(true)}>
              Mostrar mais {escondidas}
            </Button>
          ) : (
            <span />
          )}
          {(cartao.restantes ?? 0) > 0 && <span>+{cartao.restantes} só na tela</span>}
        </footer>
      )}
    </section>
  );
}
