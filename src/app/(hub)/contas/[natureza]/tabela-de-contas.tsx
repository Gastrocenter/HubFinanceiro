"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Filter } from "lucide-react";
import { cn } from "cn";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatarReais } from "@/dominio/formatar-reais";
import { alternar, comFiltros, SITUACOES, type FiltrosDeContas, type SituacaoDoFiltro } from "@/contas/filtros";
import { textoDaProntidao, type Prontidao } from "@/omie/prontidao";
import { ConfirmarEnvio } from "../../omie/confirmar-envio";

export type ContaDaTabela = {
  id: string;
  /** Datas ISO para ordenar; o texto é o que aparece. */
  entrada: string;
  entradaTexto: string;
  vencimento: string;
  vencimentoTexto: string;
  efetivacao: string;
  efetivacaoTexto: string;
  numero: string;
  pessoa: string;
  categoria: string;
  item: string;
  /** Texto exato (ADR-0004). */
  valor: string;
  situacao: SituacaoDoFiltro;
  /** De onde vem a baixa: do Omie (conta enviada, depois do corte) ou do ProDoctor (issue 28). */
  baixaPeloOmie: boolean;
  /** Se a conta está pronta para o Omie ou o que falta (issue 25). */
  omie: Prontidao;
};

type Opcao = { slug: string; nome: string };

/**
 * Filtro no cabeçalho da coluna: escreve no endereço, o mesmo estado do painel e do menu de categorias (D-7).
 * Sem o filtro, a tabela mostraria só um recorte do que os cartões somam.
 */
function FiltroNoCabecalho({ titulo, opcoes, marcadas, hrefDe }: {
  titulo: string; opcoes: Opcao[]; marcadas: string[]; hrefDe: (proximas: string[]) => string;
}) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="-mx-2 h-7 px-2 text-xs font-medium text-muted-foreground hover:text-foreground">
          {titulo}
          <Filter className={cn("size-3.5", marcadas.length === 0 && "opacity-50")} aria-hidden />
          {marcadas.length > 0 && <span className="tabular-nums">· {marcadas.length}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
        <DropdownMenuLabel>Filtrar por {titulo.toLowerCase()}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {opcoes.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.slug}
            checked={marcadas.includes(o.slug)}
            onCheckedChange={() => router.push(hrefDe(alternar(marcadas, o.slug)))}
          >
            {o.nome}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const c = colunasDe<ContaDaTabela>();

export function TabelaDeContas({ contas, caminho, filtros, hoje, categorias, rotuloEfetivacao, rotuloEfetivada, rotuloPessoa, envio }: {
  contas: ContaDaTabela[];
  caminho: string;
  filtros: FiltrosDeContas;
  hoje: string;
  categorias: Opcao[];
  rotuloEfetivacao: string;
  rotuloEfetivada: string;
  rotuloPessoa: string;
  /** Quem tem `enviar_omie` marca contas e envia (issue 26); sem isso, a tabela não tem seleção. */
  envio?: { nomeDoApp: Record<string, string> };
}) {
  const [escolhidas, setEscolhidas] = useState<ContaDaTabela[]>([]);
  const colunas = useMemo(() => {
    const situacoes: Opcao[] = [
      { slug: "aberta", nome: "Em aberto" },
      { slug: "vencida", nome: "Vencida" },
      { slug: "efetivada", nome: rotuloEfetivada },
    ];
    const data = (id: "entrada" | "vencimento" | "efetivacao", titulo: string) =>
      c.accessor(id, {
        meta: { rotulo: titulo },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo={titulo} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original[`${id}Texto`]}</span>,
        sortFn: "text",
        enableGlobalFilter: false,
      });
    return c.columns([
      data("entrada", "Entrada"),
      data("vencimento", "Vencimento"),
      data("efetivacao", rotuloEfetivacao),
      c.accessor("numero", {
        meta: { rotulo: "Nº" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Nº" />,
        cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
        sortFn: "alphanumeric",
      }),
      c.accessor("pessoa", {
        meta: { rotulo: rotuloPessoa },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo={rotuloPessoa} />,
      }),
      c.accessor("categoria", {
        meta: { rotulo: "Categoria" },
        header: () => (
          <FiltroNoCabecalho
            titulo="Categoria"
            opcoes={categorias}
            marcadas={filtros.categorias}
            hrefDe={(proximas) => comFiltros(caminho, filtros, { categorias: proximas }, hoje)}
          />
        ),
      }),
      c.accessor("item", {
        meta: { rotulo: "Item" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Item" />,
      }),
      c.accessor("valor", {
        meta: { rotulo: "Valor", alinhar: "direita" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Valor" />,
        cell: ({ getValue }) => formatarReais(getValue()),
        sortFn: "valorExato",
        enableGlobalFilter: false,
      }),
      c.accessor("situacao", {
        meta: { rotulo: "Situação" },
        header: () => (
          <FiltroNoCabecalho
            titulo="Situação"
            opcoes={situacoes}
            marcadas={filtros.situacoes}
            hrefDe={(proximas) =>
              comFiltros(caminho, filtros, { situacoes: SITUACOES.filter((s) => proximas.includes(s)) }, hoje)
            }
          />
        ),
        cell: ({ row }) => {
          const origem = row.original.baixaPeloOmie ? "Omie" : "ProDoctor";
          const status =
            row.original.situacao === "efetivada" ? (
              <Status tom="sucesso">{rotuloEfetivada} em {row.original.efetivacaoTexto}</Status>
            ) : row.original.situacao === "vencida" ? (
              <Status tom="erro">Vencida</Status>
            ) : (
              <Status tom="neutro">Em aberto</Status>
            );
          return (
            <span className="inline-flex flex-col items-start gap-0.5" title={`Baixa pelo ${origem}`}>
              {status}
              <span className="text-xs text-muted-foreground">pelo {origem}</span>
            </span>
          );
        },
        enableGlobalFilter: false,
      }),
      c.accessor((l) => textoDaProntidao(l.omie), {
        id: "omie",
        meta: { rotulo: "Omie" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Omie" />,
        cell: ({ row }) => {
          const p = row.original.omie;
          const texto = textoDaProntidao(p);
          if (p.estado === "pronta") return <Status tom="sucesso">{texto}</Status>;
          if (p.estado === "enviada") return <Status tom="info">{texto}</Status>;
          if (p.estado === "falta") return <Status tom="atencao" className="whitespace-normal">{texto}</Status>;
          return <span className="text-xs text-muted-foreground">{texto}</span>;
        },
      }),
    ]);
  }, [caminho, filtros, hoje, categorias, rotuloEfetivacao, rotuloEfetivada, rotuloPessoa]);

  // Só a conta pronta vai: a taxa de cartão leva o dia inteiro junto, e o resto a confirmação mostra com o motivo.
  const prontas = escolhidas.filter((l) => l.omie.estado === "pronta");
  return (
    <div className="flex flex-col gap-3">
    {envio && (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <ConfirmarEnvio
          escolha={{ contas: prontas.map((l) => Number(l.id)) }}
          nomeDoApp={envio.nomeDoApp}
          rotulo={prontas.length > 0 ? `Enviar ${prontas.length} ao Omie` : "Enviar ao Omie"}
        />
        <span className="text-muted-foreground">
          {escolhidas.length > prontas.length
            ? `${escolhidas.length - prontas.length} marcada(s) não estão prontas e ficam de fora.`
            : "Marque as contas prontas na tabela."}
        </span>
      </div>
    )}
    <DataTable
      columns={colunas}
      data={contas}
      getRowId={(l) => l.id}
      selecionavel={Boolean(envio)}
      aoMudarSelecao={setEscolhidas}
      busca={{ placeholder: `Buscar por ${rotuloPessoa.toLowerCase()}, nº, item…` }}
      escolherColunas
      tamanhoPagina={50}
      densidade="compacta"
      vazio="Nenhuma conta com esses filtros."
    />
    </div>
  );
}
