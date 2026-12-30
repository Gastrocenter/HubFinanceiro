"use client";

import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  metaHelper,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type Column,
  type ColumnDef,
  type RowData,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Columns3, Search } from "lucide-react";
import { cn } from "cn";
import { contemBusca } from "@/cadastros/busca";
import { compararValores, type ValorExato } from "@/dominio/valor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface MetaDaColuna {
  /** Nome legível no menu de colunas. */
  rotulo?: string;
  /** Alinha cabeçalho e célula (valores à direita, com números tabulares). */
  alinhar?: "esquerda" | "direita";
}

type LinhaComValor = { getValue: <T>(id: string) => T };

/** Ordena uma coluna de ValorExato (texto) sem ponto flutuante. Nulos vão para o fim. */
function valorExato(a: LinhaComValor, b: LinhaComValor, id: string): number {
  const x = a.getValue<ValorExato | null>(id);
  const y = b.getValue<ValorExato | null>(id);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return compararValores(x, y);
}

/** A busca não distingue acento nem maiúscula: "sao jose" acha "São José". */
const semAcento = (linha: LinhaComValor, id: string, busca: unknown) => contemBusca(String(linha.getValue(id) ?? ""), String(busca ?? ""));

/**
 * Recursos do TanStack Table v9 que a DataTable usa. Fica fora do render (entrada estável).
 * Colunas de dinheiro usam `sortFn: "valorExato"`.
 */
export const recursosDaTabela = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    text: sortFn_text,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    valorExato,
  },
  columnMeta: metaHelper<MetaDaColuna>(),
});

export type RecursosDaTabela = typeof recursosDaTabela;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- TValue varia por coluna; é o tipo que o columnHelper.columns devolve.
export type ColunaDaTabela<TData extends RowData> = ColumnDef<RecursosDaTabela, TData, any>;

/** Helper tipado para declarar colunas: `const c = colunasDe<Recebivel>(); c.columns([c.accessor("id", {...})])`. */
export const colunasDe = <TData extends RowData>() => createColumnHelper<RecursosDaTabela, TData>();

export interface DataTableProps<TData extends RowData> {
  /** Declare fora do render (ou em useMemo): colunas novas a cada render refazem a tabela. */
  columns: ColunaDaTabela<TData>[];
  data: TData[];
  /** Id estável da linha (seleção sobrevive a ordenar e filtrar). Sem ele, usa o índice. */
  getRowId?: (linha: TData) => string;
  /** Mostra a busca, que procura em todas as colunas filtráveis. */
  busca?: { placeholder?: string };
  /** Os filtros da lista (`FiltroNoEndereco`), na mesma barra da busca. */
  filtros?: React.ReactNode;
  /** Linhas por página. `false` desliga a paginação. */
  tamanhoPagina?: number | false;
  /** Coluna de checkbox à esquerda. */
  selecionavel?: boolean;
  /** Só as linhas que passam aqui ganham checkbox (as outras ficam sem). Padrão: todas. */
  podeSelecionar?: (linha: TData) => boolean;
  /** Recebe as linhas selecionadas que estão à vista: a busca esconde, e o que está escondido nunca vai junto. */
  aoMudarSelecao?: (linhas: TData[]) => void;
  /** Barra acima da tabela com as linhas selecionadas à vista e o que fazer com elas; `limpar` desmarca tudo. */
  barraDeSelecao?: (linhas: TData[], limpar: () => void) => React.ReactNode;
  /** Menu para esconder e mostrar colunas. */
  escolherColunas?: boolean;
  /** Colunas (ids) escondidas até a pessoa escolher mostrar. */
  colunasOcultas?: string[];
  /** Guarda no navegador as colunas que a pessoa escolheu, com esta chave. */
  guardarColunasEm?: string;
  /** O cabeçalho fica à vista ao rolar: a tabela rola dentro de uma caixa da altura da tela. */
  cabecalhoFixo?: boolean;
  /** Atalhos: "/" vai para a busca e Esc desmarca a seleção. */
  atalhos?: boolean;
  /** Em tela estreita (abaixo de `sm`), cada linha vira este cartão em vez da tabela. */
  cartao?: (linha: TData) => React.ReactNode;
  /** Clique na linha (ou no cartão) fora de botão, link e checkbox. Dê também um botão na linha: teclado não clica em linha. */
  aoAbrirLinha?: (linha: TData) => void;
  densidade?: "normal" | "compacta";
  carregando?: boolean;
  /** O que mostrar sem nenhuma linha (ou nenhuma que passe na busca). */
  vazio?: React.ReactNode;
  /** Linha de rodapé (por exemplo, o total). Recebe as linhas que passam na busca. */
  rodape?: (linhas: TData[]) => React.ReactNode;
  className?: string;
}

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const auxiliarGenerico = colunasDe<Record<string, unknown>>();

/** A marcação com Shift: o clique marca (ou desmarca) da última linha clicada até esta, na ordem que está na tela. */
type Marcar = (id: string, marcar: boolean, intervalo: boolean) => void;
const MarcarLinha = createContext<Marcar>(() => {});

/** O checkbox de uma linha. Usa `onClick` para saber do Shift; a barra de espaço também chega como clique. */
function CaixaDaLinha({ id, marcada, rotulo, className }: { id: string; marcada: boolean; rotulo: string; className?: string }) {
  const marcar = useContext(MarcarLinha);
  return (
    <Checkbox
      className={className}
      checked={marcada}
      onClick={(e) => {
        e.preventDefault();
        marcar(id, !marcada, e.shiftKey);
      }}
      aria-label={rotulo}
    />
  );
}

/**
 * A coluna de checkbox. O cabeçalho marca todas as linhas do filtro que podem ser marcadas (não só as da página), e diz
 * quantas são.
 */
const colunaDeSelecao = auxiliarGenerico.display({
    id: "_selecao",
    header: ({ table }) => {
      const podem = table.getFilteredRowModel().rows.filter((r) => r.getCanSelect());
      const marcadas = podem.filter((r) => r.getIsSelected()).length;
      return (
        <Checkbox
          checked={podem.length > 0 && marcadas === podem.length ? true : marcadas > 0 ? "indeterminate" : false}
          disabled={podem.length === 0}
          onCheckedChange={(v) =>
            table.setRowSelection(v === true ? Object.fromEntries(podem.map((r) => [r.id, true])) : {})
          }
          aria-label={`Selecionar as ${podem.length} linhas do filtro`}
          title={`Selecionar as ${podem.length} linhas do filtro`}
        />
      );
    },
    cell: ({ row }) =>
      row.getCanSelect() ? <CaixaDaLinha id={row.id} marcada={row.getIsSelected()} rotulo="Selecionar linha" /> : null,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false,
  });

/** Foco num campo de texto: os atalhos de uma tecla só não disparam enquanto a pessoa escreve. */
const escrevendo = (alvo: EventTarget | null) =>
  alvo instanceof HTMLElement && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName));

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  busca,
  tamanhoPagina = 10,
  selecionavel = false,
  podeSelecionar,
  aoMudarSelecao,
  barraDeSelecao,
  filtros,
  escolherColunas = false,
  colunasOcultas,
  guardarColunasEm,
  cabecalhoFixo = false,
  atalhos = false,
  cartao,
  aoAbrirLinha,
  densidade = "normal",
  carregando = false,
  vazio = "Nenhum registro.",
  rodape,
  className,
}: DataTableProps<TData>) {
  const todasAsColunas = selecionavel
    ? [colunaDeSelecao as unknown as ColunaDaTabela<TData>, ...columns]
    : columns;

  // Estado interno da tabela (ordenação, busca, colunas, seleção, página); table.state o expõe ao render.
  const table = useTable({
    features: recursosDaTabela,
    data,
    columns: todasAsColunas,
    getRowId,
    globalFilterFn: semAcento,
    enableRowSelection: selecionavel ? (podeSelecionar ? (r) => podeSelecionar(r.original) : true) : false,
    manualPagination: tamanhoPagina === false,
    initialState: {
      pagination: { pageIndex: 0, pageSize: tamanhoPagina === false ? 10 : tamanhoPagina },
      columnVisibility: Object.fromEntries((colunasOcultas ?? []).map((id) => [id, false])),
    },
  });

  const atual = useRef({ aoMudarSelecao, table });
  useEffect(() => {
    atual.current = { aoMudarSelecao, table };
  });

  // Shift+clique: da última linha clicada até esta, na ordem da tela (busca e ordenação valem; páginas não importam).
  const ultima = useRef<string | null>(null);
  const marcar = useCallback<Marcar>((id, valor, intervalo) => {
    const table = atual.current.table;
    const ordem = table.getPrePaginatedRowModel().rows.filter((r) => r.getCanSelect()).map((r) => r.id);
    const ate = ordem.indexOf(id);
    const de = intervalo && ultima.current ? ordem.indexOf(ultima.current) : -1;
    const ids = de >= 0 && ate >= 0 ? ordem.slice(Math.min(de, ate), Math.max(de, ate) + 1) : [id];
    table.setRowSelection((antes) => {
      const proxima = { ...antes };
      for (const i of ids) {
        if (valor) proxima[i] = true;
        else delete proxima[i];
      }
      return proxima;
    });
    ultima.current = id;
  }, []);

  // As colunas escolhidas ficam no navegador. Lidas depois de montar, para o HTML do servidor ser o mesmo do primeiro render.
  const visiveis = table.state.columnVisibility;
  const leuColunas = useRef(false);
  useEffect(() => {
    if (!guardarColunasEm) return;
    if (!leuColunas.current) {
      leuColunas.current = true;
      try {
        const guardadas = JSON.parse(localStorage.getItem(guardarColunasEm) ?? "null");
        if (guardadas && typeof guardadas === "object") {
          atual.current.table.setColumnVisibility((antes) => ({ ...antes, ...guardadas }));
        }
      } catch {
        // Valor estragado: fica o padrão.
      }
      return;
    }
    localStorage.setItem(guardarColunasEm, JSON.stringify(visiveis));
  }, [guardarColunasEm, visiveis]);

  // Avisa quem usa a tabela quando a seleção (ou os dados) muda. O ref guarda o callback e a tabela porque os dois são
  // novos a cada render: `useTable` devolve outro objeto sempre. Depender deles repetia o aviso a cada render, e quem
  // guarda a seleção em estado entrava num laço sem fim que travava as transições da tela (issue 48).
  const selecao = table.state.rowSelection;
  const busca_ = table.state.globalFilter;
  // Só as marcadas que estão à vista e ainda podem ser marcadas: uma linha escondida pela busca, ou que mudou de estado
  // depois de marcada, nunca vai junto numa ação em lote.
  const marcadasAVista = () =>
    table.getFilteredSelectedRowModel().rows.filter((r) => r.getCanSelect()).map((r) => r.original);
  useEffect(() => {
    const t = atual.current.table;
    atual.current.aoMudarSelecao?.(t.getFilteredSelectedRowModel().rows.filter((r) => r.getCanSelect()).map((r) => r.original));
  }, [selecao, data, busca_]);

  const campoDeBusca = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!atalhos) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "/" && !escrevendo(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        campoDeBusca.current?.focus();
      }
      // Esc com um diálogo ou menu aberto fecha o diálogo, não a seleção.
      if (e.key === "Escape" && !escrevendo(e.target) && !document.querySelector('[role="dialog"], [role="menu"]')) {
        atual.current.table.resetRowSelection();
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [atalhos]);

  // O clique que vem de um diálogo ou menu aberto pela linha chega aqui pela árvore do React, mas não está dentro dela.
  const abrirNoClique = (linha: TData) =>
    aoAbrirLinha &&
    ((e: React.MouseEvent<HTMLElement>) => {
      const alvo = e.target as HTMLElement;
      if (!e.currentTarget.contains(alvo) || alvo.closest("a, button, input, label, [role=checkbox]")) return;
      if (window.getSelection()?.toString()) return;
      aoAbrirLinha(linha);
    });

  const celula = densidade === "compacta" ? "py-1.5" : "py-2.5";
  const linhas = table.getRowModel().rows;
  const totalColunas = table.getVisibleLeafColumns().length;
  const selecionadas = marcadasAVista();

  return (
    <MarcarLinha.Provider value={marcar}>
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      {(busca || filtros || escolherColunas) && (
        <div className="flex flex-wrap items-center gap-2">
          {busca && (
            <div className="relative max-w-sm min-w-52 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                ref={campoDeBusca}
                value={String(table.state.globalFilter ?? "")}
                onChange={(e) => table.setGlobalFilter(e.target.value)}
                placeholder={busca.placeholder ?? "Buscar…"}
                aria-label={busca.placeholder ?? "Buscar na tabela"}
                aria-keyshortcuts={atalhos ? "/" : undefined}
                className="pl-9"
              />
            </div>
          )}
          {filtros && <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{filtros}</div>}
          {escolherColunas && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className={cn(!filtros && "ml-auto", cartao && "max-sm:hidden")}>
                  <Columns3 data-icon="inline-start" />
                  Colunas
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>Mostrar colunas</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                  .getAllLeafColumns()
                  .filter((c) => c.getCanHide())
                  .map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.id}
                      checked={c.getIsVisible()}
                      onCheckedChange={(v) => c.toggleVisibility(!!v)}
                      onSelect={(e) => e.preventDefault()}
                    >
                      {typeof c.columnDef.meta?.rotulo === "string" ? c.columnDef.meta.rotulo : c.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}

      {barraDeSelecao?.(selecionadas, () => table.resetRowSelection())}

      {cartao && (
        <ul className="flex flex-col gap-2 sm:hidden" aria-busy={carregando || undefined}>
          {linhas.length ? (
            linhas.map((linha) => (
              <li
                key={linha.id}
                data-state={linha.getIsSelected() ? "selected" : undefined}
                onClick={abrirNoClique(linha.original)}
                className={cn("flex gap-3 rounded-2xl bg-card p-3 data-[state=selected]:bg-accent", aoAbrirLinha && "cursor-pointer")}
              >
                {selecionavel && linha.getCanSelect() && (
                  <CaixaDaLinha className="mt-0.5" id={linha.id} marcada={linha.getIsSelected()} rotulo="Selecionar" />
                )}
                <div className="min-w-0 flex-1">{cartao(linha.original)}</div>
              </li>
            ))
          ) : (
            <li className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground">{vazio}</li>
          )}
        </ul>
      )}

      <div className={cn("overflow-hidden rounded-[20px] bg-card px-1", cartao && "hidden sm:block")}>
        <Table
          aria-busy={carregando || undefined}
          containerClassName={cabecalhoFixo ? "max-h-[calc(100dvh-10rem)] overflow-auto" : undefined}
        >
          <TableHeader className={cn(cabecalhoFixo && "sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]")}>
            {table.getHeaderGroups().map((grupo) => (
              <TableRow key={grupo.id} className="hover:bg-transparent">
                {grupo.headers.map((h) => {
                  const ordem = h.column.getIsSorted();
                  return (
                    <TableHead
                      key={h.id}
                      aria-sort={
                        h.column.getCanSort()
                          ? ordem === "asc"
                            ? "ascending"
                            : ordem === "desc"
                              ? "descending"
                              : "none"
                          : undefined
                      }
                      className={cn(
                                                h.column.columnDef.meta?.alinhar === "direita" && "text-right",
                        h.column.id === "_selecao" && "w-10",
                      )}
                    >
                      {h.isPlaceholder ? null : <table.FlexRender header={h} />}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {carregando ? (
              Array.from({ length: tamanhoPagina === false ? 5 : Math.min(tamanhoPagina, 5) }, (_, i) => (
                <TableRow key={`carregando-${i}`} className="hover:bg-transparent">
                  {Array.from({ length: totalColunas }, (_, j) => (
                    <TableCell key={j} className={cn("px-4", celula)}>
                      <div className="h-4 w-full max-w-32 animate-pulse rounded-md bg-muted" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : linhas.length ? (
              linhas.map((linha) => (
                <TableRow
                  key={linha.id}
                  data-state={linha.getIsSelected() ? "selected" : undefined}
                  onClick={abrirNoClique(linha.original)}
                  className={cn("data-[state=selected]:bg-accent", aoAbrirLinha && "cursor-pointer")}
                >
                  {linha.getVisibleCells().map((c) => (
                    <TableCell
                      key={c.id}
                      className={cn(
                        "px-4",
                        celula,
                        c.column.columnDef.meta?.alinhar === "direita" && "text-right tabular-nums",
                      )}
                    >
                      <table.FlexRender cell={c} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={totalColunas} className="h-28 text-center text-muted-foreground">
                  {vazio}
                </TableCell>
              </TableRow>
            )}
          </TableBody>

          {rodape && !carregando && linhas.length > 0 && (
            <TableFooter className="bg-muted/60">
              {rodape(table.getFilteredRowModel().rows.map((r) => r.original))}
            </TableFooter>
          )}
        </Table>
      </div>

      {(selecionavel || tamanhoPagina !== false) && (
        <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
          <span aria-live="polite">
            {selecionadas.length > 0 && `${contar(selecionadas.length, "marcado", "marcados")} de `}
            {contar(table.getFilteredRowModel().rows.length, "registro", "registros")}
          </span>
          {tamanhoPagina !== false && (
            <div className="flex items-center gap-2">
              <span>
                Página {table.state.pagination.pageIndex + 1} de {Math.max(table.getPageCount(), 1)}
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                aria-label="Página anterior"
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                aria-label="Próxima página"
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
    </MarcarLinha.Provider>
  );
}

/** Um dado no cartão do celular: o nome da coluna à esquerda, porque lá não há cabeçalho. */
export function DadoDoCartao({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2">
      <span className="text-muted-foreground">{rotulo}</span>
      <div className="min-w-0 tabular-nums">{children}</div>
    </div>
  );
}

/** Cabeçalho clicável que alterna a ordenação (crescente → decrescente → sem ordem). */
export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  titulo,
  className,
}: {
  column: Column<RecursosDaTabela, TData, TValue>;
  titulo: string;
  className?: string;
}) {
  if (!column.getCanSort()) return <span className={className}>{titulo}</span>;
  const ordem = column.getIsSorted();
  const Icone = ordem === "asc" ? ArrowUp : ordem === "desc" ? ArrowDown : ChevronsUpDown;
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={column.getToggleSortingHandler()}
      className={cn(
        "-mx-2 h-7 px-2 text-xs font-medium text-muted-foreground hover:text-foreground",
        column.columnDef.meta?.alinhar === "direita" && "ml-auto flex",
        className,
      )}
    >
      {titulo}
      <Icone className={cn("size-3.5", !ordem && "opacity-50")} aria-hidden />
    </Button>
  );
}
