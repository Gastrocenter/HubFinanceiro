"use client";

import { useMemo, useState } from "react";
import { Ellipsis } from "lucide-react";
import { faltaNoItem, type LinhaDeItem, type Natureza } from "@/contas/categorias";
import { estadoDaCategoriaOmie, semSufixoDaUnidade, type OpcoesPorApp } from "@/omie/de-para";
import { colunasDe, DadoDoCartao, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { EscolherNaLista } from "@/components/escolher-na-lista";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { trocarCategoria, trocarCategoriaDoOmie, trocarGrupoDoDre } from "./acoes";

export type OpcaoDeCategoria = { id: number; nome: string };
export type OpcaoDeGrupo = { slug: string; nome: string };
export type AppDoOmie = { codigo: string; nome: string };

/** O que as células e as janelas precisam, igual para todas as linhas. */
type Plano = { natureza: Natureza; opcoes: OpcaoDeCategoria[]; grupos: OpcaoDeGrupo[]; opcoesOmie: OpcoesPorApp; apps: AppDoOmie[] };

const quantasContas = (n: number) => (n === 1 ? "a conta" : `as ${n.toLocaleString("pt-BR")} contas`);

/** As três escolhas do item, num menu só: categoria do Hub, linha do DRE e a categoria de cada app do Omie. */
function Mudar({ linha, plano }: { linha: LinhaDeItem; plano: Plano }) {
  const [janela, setJanela] = useState<"categoria" | "grupo" | AppDoOmie | null>(null);
  const { natureza, opcoes, grupos, opcoesOmie, apps } = plano;
  const comum = { campos: { natureza, item: linha.item }, aoFechar: () => setJanela(null) };
  // Sem categoria que aceite lançamento no app, não há o que ligar.
  const appsComPlano = apps.filter((a) => (opcoesOmie[a.codigo] ?? []).length > 0 || linha.categoriasOmie?.[a.codigo]);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Mudar ${linha.item}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem onSelect={() => setJanela("categoria")}>Mudar a categoria</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setJanela("grupo")}>Mudar o grupo do DRE</DropdownMenuItem>
          {appsComPlano.map((a) => (
            <DropdownMenuItem key={a.codigo} onSelect={() => setJanela(a)}>
              Mudar no Omie de {a.nome}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {janela === "categoria" && (
        <EscolherNaLista
          {...comum}
          titulo={`Categoria de ${linha.item}`}
          descricao={`Muda ${quantasContas(linha.contas)} do item em Contas a pagar e a receber, em todas as unidades. Dá para voltar atrás.`}
          acao={trocarCategoria}
          campo="categoria"
          atual={linha.categoriaId === null ? "" : String(linha.categoriaId)}
          opcoes={opcoes.map((o) => ({ valor: String(o.id), rotulo: o.nome }))}
          nenhuma="Sem categoria"
          placeholder="Buscar categoria"
        />
      )}
      {janela === "grupo" && (
        <EscolherNaLista
          {...comum}
          titulo={`Grupo do DRE de ${linha.item}`}
          descricao={`É a linha do DRE em que ${linha.contas === 1 ? "a conta do item entra" : `${quantasContas(linha.contas)} do item entram`}, em todas as unidades. Mudar muda os números do DRE.`}
          acao={trocarGrupoDoDre}
          campo="grupo"
          atual={linha.grupoDoDre ?? ""}
          opcoes={grupos.map((g) => ({ valor: g.slug, rotulo: g.nome }))}
          nenhuma="Sem grupo"
          placeholder="Buscar grupo"
        />
      )}
      {janela !== null && typeof janela === "object" && (
        <EscolherNaLista
          titulo={`${linha.item} no Omie de ${janela.nome}`}
          descricao="As próximas contas do item vão ao Omie nesta categoria. Sem categoria, elas não vão."
          acao={trocarCategoriaDoOmie}
          campos={{ ...comum.campos, app: janela.codigo }}
          aoFechar={comum.aoFechar}
          campo="codigo"
          atual={linha.categoriasOmie?.[janela.codigo] ?? ""}
          opcoes={(opcoesOmie[janela.codigo] ?? []).map((o) => ({ valor: o.codigo, rotulo: o.descricao, detalhe: o.codigo }))}
          nenhuma="Sem categoria do Omie"
          placeholder="Buscar nome ou código"
        />
      )}
    </>
  );
}

function Item({ linha }: { linha: LinhaDeItem }) {
  return (
    <span className="flex min-w-48 flex-col items-start whitespace-normal">
      <span className="font-medium">{linha.item}</span>
      <span className="text-xs text-muted-foreground">
        {linha.unidades}
        {linha.foraDoPlano && " · grupo do plano, sem item"}
      </span>
    </span>
  );
}

/** Só é aviso quando há contas esperando; item sem conta nenhuma fica discreto. */
const Falta = ({ linha, children }: { linha: LinhaDeItem; children: string }) =>
  linha.contas > 0 ? <Status tom="atencao">{children}</Status> : <span className="text-muted-foreground">{children}</span>;

const Categoria = ({ linha }: { linha: LinhaDeItem }) =>
  linha.categoria === null ? <Falta linha={linha}>Sem categoria</Falta> : <span className="block min-w-32 whitespace-normal">{linha.categoria}</span>;

function Grupo({ linha, nomes }: { linha: LinhaDeItem; nomes: Map<string, string> }) {
  if (linha.grupoDoDre) return <span className="block min-w-32 whitespace-normal">{nomes.get(linha.grupoDoDre) ?? linha.grupoDoDre}</span>;
  // Transferência e transição de sistema ficam fora do DRE de propósito.
  return faltaNoItem(linha).includes("grupo") ? <Falta linha={linha}>Sem grupo</Falta> : <span className="text-muted-foreground">Fora do DRE</span>;
}

const noOmie = (l: LinhaDeItem, { apps, opcoesOmie }: Plano) =>
  apps.map((app) => ({ app, ...estadoDaCategoriaOmie(l.categoriasOmie?.[app.codigo] ?? null, opcoesOmie[app.codigo] ?? []) }));

function NoOmie({ linha, plano }: { linha: LinhaDeItem; plano: Plano }) {
  const estados = noOmie(linha, plano);
  // A mesma categoria nos dois apps, que é o normal, ocupa uma linha só.
  const nomes = new Set(estados.map((e) => (e.estado === "ligada" ? semSufixoDaUnidade(e.opcao.descricao) : null)));
  const [mesmo] = nomes;
  if (estados.length > 1 && nomes.size === 1 && mesmo) {
    return (
      <span className="flex flex-col sm:min-w-44 whitespace-normal">
        <span>{mesmo}</span>
        <span className="text-xs text-muted-foreground">Nos dois apps</span>
      </span>
    );
  }
  return (
    <ul className="flex flex-col sm:min-w-44 gap-1.5 whitespace-normal">
      {estados.map((e) => (
        <li key={e.app.codigo} className="flex flex-col items-start">
          <span className="text-xs text-muted-foreground">{e.app.nome}</span>
          {e.estado === "ligada" ? (
            <span title={e.opcao.codigo}>{e.opcao.descricao}</span>
          ) : e.estado === "invalida" ? (
            <Status tom="erro">Não existe mais no Omie</Status>
          ) : linha.faltaNoOmie?.includes(e.app.codigo) ? (
            <Status tom="atencao">Sem categoria</Status>
          ) : (
            <span className="text-muted-foreground">Sem categoria</span>
          )}
        </li>
      ))}
    </ul>
  );
}

const c = colunasDe<LinhaDeItem>();

function colunas(plano: Plano, nomes: Map<string, string>) {
  return c.columns([
    c.accessor((l) => `${l.item} ${l.unidades}`, {
      id: "item",
      meta: { rotulo: "Item do ProDoctor" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Item do ProDoctor" />,
      cell: ({ row }) => <Item linha={row.original} />,
    }),
    c.accessor("contas", {
      meta: { rotulo: "Contas", alinhar: "direita" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Contas" />,
      cell: ({ getValue }) => getValue().toLocaleString("pt-BR"),
      enableGlobalFilter: false,
    }),
    c.accessor((l) => l.categoria ?? "Sem categoria", {
      id: "categoria",
      meta: { rotulo: "Categoria" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Categoria" />,
      cell: ({ row }) => <Categoria linha={row.original} />,
    }),
    c.accessor((l) => (l.grupoDoDre ? (nomes.get(l.grupoDoDre) ?? l.grupoDoDre) : "Sem grupo"), {
      id: "grupoDoDre",
      meta: { rotulo: "Grupo do DRE" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Grupo do DRE" />,
      cell: ({ row }) => <Grupo linha={row.original} nomes={nomes} />,
    }),
    c.accessor((l) => noOmie(l, plano).map((e) => (e.estado === "ligada" ? `${e.opcao.codigo} ${e.opcao.descricao}` : "")).join(" "), {
      id: "categoriaOmie",
      meta: { rotulo: "Categoria no Omie" },
      header: "Categoria no Omie",
      enableSorting: false,
      cell: ({ row }) => <NoOmie linha={row.original} plano={plano} />,
    }),
    c.display({
      id: "acoes",
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Mudar linha={row.original} plano={plano} />
        </div>
      ),
    }),
  ]);
}

export function TabelaDeItens({ linhas, filtros, natureza, opcoes, grupos, opcoesOmie, apps }: { linhas: LinhaDeItem[]; filtros: React.ReactNode } & Plano) {
  // As colunas dependem das opções (vindas do servidor): refeitas só quando elas mudam.
  const plano = useMemo(() => ({ natureza, opcoes, grupos, opcoesOmie, apps }), [natureza, opcoes, grupos, opcoesOmie, apps]);
  const nomes = useMemo(() => new Map(grupos.map((g) => [g.slug, g.nome])), [grupos]);
  const atuais = useMemo(() => colunas(plano, nomes), [plano, nomes]);
  return (
    <DataTable
      columns={atuais}
      data={linhas}
      getRowId={(l) => l.item}
      busca={{ placeholder: "Buscar item, categoria ou grupo" }}
      filtros={filtros}
      tamanhoPagina={25}
      vazio={linhas.length === 0 ? "Nenhum item nessa situação." : "Nenhum item com esse texto."}
      cartao={(l) => (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <Item linha={l} />
            <Mudar linha={l} plano={plano} />
          </div>
          <DadoDoCartao rotulo="Contas">{l.contas.toLocaleString("pt-BR")}</DadoDoCartao>
          <DadoDoCartao rotulo="Categoria">
            <Categoria linha={l} />
          </DadoDoCartao>
          <DadoDoCartao rotulo="Grupo do DRE">
            <Grupo linha={l} nomes={nomes} />
          </DadoDoCartao>
          <DadoDoCartao rotulo="No Omie">
            <NoOmie linha={l} plano={plano} />
          </DadoDoCartao>
        </div>
      )}
    />
  );
}
