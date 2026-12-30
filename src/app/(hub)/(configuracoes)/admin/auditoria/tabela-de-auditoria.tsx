"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export type EventoDeAuditoria = {
  id: number;
  /** ISO, para ordenar. */
  quando: string;
  quandoTexto: string;
  acao: string;
  alvo: string;
  usuario: string;
  campos: { rotulo: string; valor: string }[];
  /** O registro como está no log, para o suporte. */
  tecnico: string;
};

function Feito({ e }: { e: EventoDeAuditoria }) {
  return (
    <span className="block min-w-56 whitespace-normal">
      <span className="font-medium">{e.acao}</span>
      {e.alvo && <span className="mt-0.5 line-clamp-2 text-muted-foreground">{e.alvo}</span>}
    </span>
  );
}

const c = colunasDe<EventoDeAuditoria>();
const colunas = (abrir: (e: EventoDeAuditoria) => void) =>
  c.columns([
    c.accessor("quando", {
      meta: { rotulo: "Quando" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Quando" />,
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.quandoTexto}</span>,
      enableGlobalFilter: false,
    }),
    c.accessor("usuario", { meta: { rotulo: "Quem" }, header: "Quem", enableSorting: false }),
    c.accessor((e) => `${e.acao} ${e.alvo}`, {
      id: "feito",
      meta: { rotulo: "O que fez" },
      header: "O que fez",
      enableSorting: false,
      cell: ({ row }) => <Feito e={row.original} />,
    }),
    c.display({
      id: "ver",
      meta: { alinhar: "direita" },
      header: () => <span className="sr-only">Detalhes</span>,
      cell: ({ row }) => (
        <Button variant="outline" size="sm" onClick={() => abrir(row.original)} aria-label={`Ver detalhes: ${row.original.acao}, ${row.original.quandoTexto}`}>
          Ver
        </Button>
      ),
    }),
  ]);

function Detalhes({ e }: { e: EventoDeAuditoria }) {
  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-8">{e.acao}</SheetTitle>
        <SheetDescription>
          {e.usuario}, em {e.quandoTexto}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6 overflow-y-auto px-4 pb-6">
        {e.campos.length === 0 ? (
          <p className="text-muted-foreground">O registro não guardou mais nada sobre esta ação.</p>
        ) : (
          <dl className="flex flex-col divide-y divide-border/60">
            {e.campos.map((campo) => (
              <div key={campo.rotulo} className="py-2">
                <dt className="text-xs text-muted-foreground">{campo.rotulo}</dt>
                <dd className="mt-0.5 break-words">{campo.valor}</dd>
              </div>
            ))}
          </dl>
        )}
        <Collapsible className="flex flex-col items-start gap-2">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
              Dados técnicos, para o suporte
              <ChevronDown data-icon="inline-end" aria-hidden />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="w-full">
            <pre className="rounded-xl bg-muted p-3 text-xs break-words whitespace-pre-wrap">{e.tecnico}</pre>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </>
  );
}

export function TabelaDeAuditoria({ eventos, filtros }: { eventos: EventoDeAuditoria[]; filtros: React.ReactNode }) {
  const [aberto, setAberto] = useState<EventoDeAuditoria | null>(null);
  const [colunasDaTela] = useState(() => colunas(setAberto));
  return (
    <>
      <DataTable
        columns={colunasDaTela}
        data={eventos}
        getRowId={(e) => String(e.id)}
        busca={{ placeholder: "Buscar por ação, nome ou conta…" }}
        filtros={filtros}
        tamanhoPagina={25}
        cartao={(e) => (
          <div className="flex flex-col items-start gap-2 text-sm">
            <Feito e={e} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {e.usuario} · {e.quandoTexto}
            </span>
            <Button variant="outline" size="sm" onClick={() => setAberto(e)}>
              Ver detalhes
            </Button>
          </div>
        )}
        vazio="Nenhum registro com esse texto."
      />
      <Sheet open={aberto !== null} onOpenChange={(v) => !v && setAberto(null)}>
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">{aberto && <Detalhes e={aberto} />}</SheetContent>
      </Sheet>
    </>
  );
}
