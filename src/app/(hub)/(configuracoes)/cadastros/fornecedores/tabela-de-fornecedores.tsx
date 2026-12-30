"use client";

import { useMemo, useState } from "react";
import { Ellipsis } from "lucide-react";
import { formatarReais } from "@/dominio/formatar-reais";
import { somarValores, type ValorExato } from "@/dominio/valor";
import { colunasDe, DadoDoCartao, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { EscolherNaLista } from "@/components/escolher-na-lista";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { ligarCadastroDoOmie } from "../acoes";

/** Um cadastro de cliente ou fornecedor lido do Omie (issue 24). */
export type ClienteDoOmie = { codigo: string; nome: string; documento: string | null };

/** Onde o nome fica num app do Omie: ligado a um cadastro, criado no envio (`codigo` nulo) ou ligado a um que sumiu. */
type Ligacao = { app: string; nomeDoApp: string; codigo: string | null; nome: string | null; sumiu: boolean; semPagamento: boolean };

export type LinhaDeFornecedor = {
  tipo: string;
  nome: string;
  unidades: string;
  contas: number;
  realizado: ValorExato;
  emAberto: ValorExato;
  /** Só os apps das unidades em que o nome tem conta; vazio não vai ao Omie. */
  ligacoes: Ligacao[];
};

type Clientes = Record<string, ClienteDoOmie[]>;

function Nome({ linha }: { linha: LinhaDeFornecedor }) {
  return (
    <span className="flex min-w-48 flex-col whitespace-normal">
      <span className="font-medium">{linha.nome}</span>
      <span className="text-xs text-muted-foreground">
        {linha.tipo} · {linha.unidades}
      </span>
      {linha.ligacoes.some((l) => l.semPagamento) && (
        <span className="text-xs font-medium">
          Falta Pix ou conta no Omie
          {linha.ligacoes.length > 1 && !linha.ligacoes.every((l) => l.semPagamento) && ` de ${linha.ligacoes.find((l) => l.semPagamento)!.nomeDoApp}`}
        </span>
      )}
    </span>
  );
}

function NoOmie({ linha }: { linha: LinhaDeFornecedor }) {
  if (linha.ligacoes.length === 0) return <span className="text-muted-foreground">Não vai ao Omie: as contas estão sem unidade</span>;
  const [primeira, ...outras] = linha.ligacoes;
  // O mesmo cadastro nos dois apps, que é o normal, ocupa uma linha só.
  if (outras.length > 0 && linha.ligacoes.every((l) => !l.sumiu && l.nome === primeira.nome)) {
    return (
      <span className="flex flex-col sm:min-w-52 whitespace-normal">
        <span className={primeira.nome ? undefined : "text-muted-foreground"}>{primeira.nome ?? "Será criado no envio"}</span>
        <span className="text-xs text-muted-foreground">Nos dois apps</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col sm:min-w-52 items-start gap-1.5 whitespace-normal">
      {linha.ligacoes.map((l) => (
        <span key={l.app} className="flex flex-col items-start">
          {linha.ligacoes.length > 1 && <span className="text-xs text-muted-foreground">{l.nomeDoApp}</span>}
          {l.sumiu ? <Status tom="erro">Excluído no Omie</Status> : l.nome ? <span>{l.nome}</span> : <span className="text-muted-foreground">Será criado no envio</span>}
        </span>
      ))}
    </span>
  );
}

function Ligar({ linha, clientes }: { linha: LinhaDeFornecedor; clientes: Clientes }) {
  const [aberta, setAberta] = useState<Ligacao | null>(null);
  // Sem cadastro lido do app não há o que escolher.
  const podem = linha.ligacoes.filter((l) => (clientes[l.app] ?? []).length > 0 || l.codigo !== null);
  if (podem.length === 0) return null;
  const verbo = (l: Ligacao) => (l.codigo === null ? "Ligar" : "Trocar");
  return (
    <>
      {podem.length === 1 ? (
        <Button variant="outline" size="sm" onClick={() => setAberta(podem[0])} aria-label={`${verbo(podem[0])} ${linha.nome} no Omie`}>
          {verbo(podem[0])}
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${linha.nome}`}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {podem.map((l) => (
              <DropdownMenuItem key={l.app} onSelect={() => setAberta(l)}>
                {verbo(l)} em {l.nomeDoApp}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {aberta && (
        <EscolherNaLista
          titulo={`${linha.nome} no Omie de ${aberta.nomeDoApp}`}
          descricao="Nos próximos envios, as contas dele entram no cadastro escolhido."
          acao={ligarCadastroDoOmie}
          campos={{ app: aberta.app, tipo: linha.tipo, nome: linha.nome }}
          campo="codigo"
          atual={aberta.codigo ?? ""}
          opcoes={(clientes[aberta.app] ?? []).map((o) => ({ valor: o.codigo, rotulo: o.nome, detalhe: o.documento }))}
          nenhuma="Criar um cadastro novo no envio"
          placeholder="Buscar nome, CNPJ ou CPF"
          aoFechar={() => setAberta(null)}
        />
      )}
    </>
  );
}

const c = colunasDe<LinhaDeFornecedor>();

const colunas = (lado: "fornecedores" | "clientes", clientes: Clientes) =>
  c.columns([
    c.accessor((l) => `${l.nome} ${l.tipo} ${l.unidades}`, {
      id: "nome",
      meta: { rotulo: "Nome" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Nome" />,
      cell: ({ row }) => <Nome linha={row.original} />,
    }),
    c.accessor("contas", {
      meta: { rotulo: "Contas", alinhar: "direita" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Contas" />,
      cell: ({ getValue }) => getValue().toLocaleString("pt-BR"),
      enableGlobalFilter: false,
    }),
    c.accessor("realizado", {
      meta: { rotulo: "Em 12 meses", alinhar: "direita" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo={lado === "fornecedores" ? "Pago em 12 meses" : "Recebido em 12 meses"} />,
      cell: ({ getValue }) => formatarReais(getValue()),
      sortFn: "valorExato",
      enableGlobalFilter: false,
    }),
    c.accessor("emAberto", {
      meta: { rotulo: "Em aberto", alinhar: "direita" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Em aberto" />,
      cell: ({ getValue }) => formatarReais(getValue()),
      sortFn: "valorExato",
      enableGlobalFilter: false,
    }),
    c.accessor((l) => l.ligacoes.map((x) => x.nome ?? "").join(" "), {
      id: "omie",
      meta: { rotulo: "Cadastro no Omie" },
      header: "Cadastro no Omie",
      enableSorting: false,
      cell: ({ row }) => <NoOmie linha={row.original} />,
    }),
    c.display({
      id: "acoes",
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Ligar linha={row.original} clientes={clientes} />
        </div>
      ),
    }),
  ]);

export function TabelaDeFornecedores({
  linhas,
  lado,
  clientes,
  filtros,
}: {
  linhas: LinhaDeFornecedor[];
  lado: "fornecedores" | "clientes";
  clientes: Clientes;
  filtros: React.ReactNode;
}) {
  const atuais = useMemo(() => colunas(lado, clientes), [lado, clientes]);
  return (
    <DataTable
      columns={atuais}
      data={linhas}
      getRowId={(l) => `${l.tipo}|${l.nome}`}
      busca={{ placeholder: "Buscar pelo nome" }}
      filtros={filtros}
      tamanhoPagina={25}
      vazio={linhas.length === 0 ? "Nenhum nome nessa situação." : "Nenhum nome com esse texto."}
      rodape={(visiveis) => (
        <TableRow>
          <TableCell className="px-4">Total</TableCell>
          <TableCell className="px-4 text-right tabular-nums">{visiveis.reduce((s, l) => s + l.contas, 0).toLocaleString("pt-BR")}</TableCell>
          <TableCell className="px-4 text-right tabular-nums">{formatarReais(somarValores(visiveis.map((l) => l.realizado)))}</TableCell>
          <TableCell className="px-4 text-right tabular-nums">{formatarReais(somarValores(visiveis.map((l) => l.emAberto)))}</TableCell>
          <TableCell colSpan={2} />
        </TableRow>
      )}
      cartao={(l) => (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <Nome linha={l} />
            <Ligar linha={l} clientes={clientes} />
          </div>
          <DadoDoCartao rotulo={lado === "fornecedores" ? "Pago em 12 meses" : "Recebido em 12 meses"}>{formatarReais(l.realizado)}</DadoDoCartao>
          <DadoDoCartao rotulo="Em aberto">{formatarReais(l.emAberto)}</DadoDoCartao>
          <DadoDoCartao rotulo="No Omie">
            <NoOmie linha={l} />
          </DadoDoCartao>
        </div>
      )}
    />
  );
}
