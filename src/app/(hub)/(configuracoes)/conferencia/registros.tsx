"use client";

import Link from "next/link";
import type { Conferir } from "@/conferencia/tarefas";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { ConferirPendencias } from "./conferir";

/** Um registro já pronto para a tela: só texto, montado no servidor. */
export type Registro = {
  id: number;
  texto: string;
  link: string | null;
  /** O que ajuda a reconhecer o registro: item, vencimento e valor. */
  detalhe: string | null;
  /** ISO, para ordenar. */
  data: string;
  dataTexto: string;
  /** Null: quem está olhando não pode fechar, ou já está fechada. */
  conferir: Conferir | null;
  /** Só nas resolvidas. */
  desfecho?: string;
};

function Nome({ r }: { r: Registro }) {
  return (
    <span className="block min-w-48 whitespace-normal">
      {r.link ? (
        <Link href={r.link} className="font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
          {r.texto}
        </Link>
      ) : (
        <span className="font-medium">{r.texto}</span>
      )}
      {r.detalhe && <span className="mt-0.5 block text-muted-foreground">{r.detalhe}</span>}
    </span>
  );
}

const c = colunasDe<Registro>();
const registro = c.accessor((r) => `${r.texto} ${r.detalhe ?? ""} ${r.desfecho ?? ""}`, {
  id: "registro",
  meta: { rotulo: "Registro" },
  header: "Registro",
  enableSorting: false,
  cell: ({ row }) => <Nome r={row.original} />,
});
const data = (titulo: string) =>
  c.accessor("data", {
    meta: { rotulo: titulo },
    header: ({ column }) => <DataTableColumnHeader column={column} titulo={titulo} />,
    cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.dataTexto}</span>,
    enableGlobalFilter: false,
  });

const ABERTAS = c.columns([
  registro,
  data("Desde"),
  c.display({
    id: "acao",
    meta: { alinhar: "direita" },
    header: () => <span className="sr-only">Ação</span>,
    cell: ({ row: { original: r } }) => r.conferir && <ConferirPendencias ids={[r.id]} conferir={r.conferir} alvo={r.texto} />,
  }),
]);
const RESOLVIDAS = c.columns([
  registro,
  c.accessor((r) => r.desfecho ?? "", {
    id: "desfecho",
    meta: { rotulo: "Como fechou" },
    header: "Como fechou",
    enableSorting: false,
    cell: ({ getValue }) => <span className="block min-w-40 whitespace-normal text-muted-foreground">{getValue()}</span>,
  }),
  data("Fechada em"),
]);

const chave = (r: Registro) => String(r.id);

/** Os registros de uma tarefa. Quando dá para fechar várias, marca-se na lista e a ação aparece em cima dela. */
export function RegistrosDaTarefa({ registros, titulo, conferir }: { registros: Registro[]; titulo: string; conferir: Conferir | null }) {
  const emLote = conferir?.emLote ?? false;
  return (
    <DataTable
      columns={ABERTAS}
      data={registros}
      getRowId={chave}
      busca={registros.length > 10 ? { placeholder: "Buscar por número, item ou valor…" } : undefined}
      tamanhoPagina={25}
      selecionavel={emLote}
      barraDeSelecao={(marcados, limpar) =>
        emLote && conferir && marcados.length > 0 ? (
          <div role="region" aria-label="Registros marcados" className="flex flex-wrap items-center gap-2 rounded-2xl bg-accent px-4 py-2 text-sm">
            <span className="mr-auto font-medium tabular-nums">
              {marcados.length} {marcados.length === 1 ? "marcada" : "marcadas"}
            </span>
            <Button variant="ghost" size="sm" onClick={limpar}>
              Desmarcar
            </Button>
            <ConferirPendencias
              ids={marcados.map((r) => r.id)}
              conferir={marcados.length === 1 ? conferir : { ...conferir, rotulo: `Marcar ${marcados.length} como conferidas` }}
              alvo={marcados.length === 1 ? marcados[0].texto : `${marcados.length} ${titulo}`}
              variante="default"
              aoConcluir={limpar}
            />
          </div>
        ) : null
      }
      cartao={(r) => (
        <div className="flex flex-col items-start gap-2 text-sm">
          <Nome r={r} />
          <span className="text-xs text-muted-foreground">Desde {r.dataTexto}</span>
          {r.conferir && <ConferirPendencias ids={[r.id]} conferir={r.conferir} alvo={r.texto} />}
        </div>
      )}
      vazio="Nenhum registro com esse texto."
    />
  );
}

export function RegistrosResolvidos({ registros }: { registros: Registro[] }) {
  return (
    <DataTable
      columns={RESOLVIDAS}
      data={registros}
      getRowId={chave}
      busca={{ placeholder: "Buscar por registro ou justificativa…" }}
      tamanhoPagina={25}
      cartao={(r) => (
        <div className="flex flex-col gap-1 text-sm">
          <Nome r={r} />
          <span className="text-muted-foreground">{r.desfecho}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{r.dataTexto}</span>
        </div>
      )}
      vazio="Nenhum registro com esse texto."
    />
  );
}
