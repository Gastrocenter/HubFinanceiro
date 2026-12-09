"use client";

import { useMemo, useState } from "react";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Status } from "@/components/status";
import { formatarReais } from "@/dominio/formatar-reais";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { Diferenca } from "@/omie/envio";
import { cancelarTituloNoOmie } from "./acoes";
import { ConfirmarEnvio } from "./confirmar-envio";

/** Uma linha da fila já pronta para a tela: nada de paciente, só o genérico "Paciente particular". */
const ORIGEM_DO_TITULO: Record<LinhaDaFila["tipo"], string> = {
  conta: "Nº",
  taxa_de_cartao: "Taxas de cartão do dia:",
  repasse: "Repasse médico, lote",
};

export type LinhaDaFila = {
  chave: string;
  app: string;
  natureza: "pagar" | "receber";
  tipo: "conta" | "taxa_de_cartao" | "repasse";
  vencimento: string;
  vencimentoTexto: string;
  numeros: string;
  cliente: string;
  item: string;
  /** Texto exato (ADR-0004). */
  valor: string;
  situacao: "nova" | "erro" | "mudou";
  /** Por que não pode ir agora; null se pode. */
  motivo: string | null;
  erro: string | null;
  diferencas: Diferenca[];
};

const c = colunasDe<LinhaDaFila>();

export function TabelaDaFila({ linhas, nomeDoApp, podeEnviar }: { linhas: LinhaDaFila[]; nomeDoApp: Record<string, string>; podeEnviar: boolean }) {
  const [escolhidas, setEscolhidas] = useState<LinhaDaFila[]>([]);
  const colunas = useMemo(
    () =>
      c.columns([
        c.accessor("vencimento", {
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Vencimento" />,
          cell: ({ row }) => <span className="tabular-nums">{row.original.vencimentoTexto}</span>,
          enableGlobalFilter: false,
        }),
        c.accessor((l) => `${nomeDoApp[l.app] ?? l.app} ${l.natureza === "pagar" ? "a pagar" : "a receber"}`, {
          id: "app",
          meta: { rotulo: "App" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="App" />,
          cell: ({ row }) => (
            <span className="whitespace-nowrap">
              {nomeDoApp[row.original.app] ?? row.original.app}
              <span className="block text-xs text-muted-foreground">{row.original.natureza === "pagar" ? "A pagar" : "A receber"}</span>
            </span>
          ),
        }),
        c.accessor("cliente", {
          meta: { rotulo: "Fornecedor ou cliente" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Fornecedor ou cliente" />,
          cell: ({ row }) => (
            <span>
              {row.original.cliente}
              <span className="block text-xs text-muted-foreground">
                {ORIGEM_DO_TITULO[row.original.tipo]} {row.original.numeros}
              </span>
            </span>
          ),
        }),
        c.accessor("item", {
          meta: { rotulo: "Item" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Item" />,
        }),
        c.accessor("valor", {
          meta: { rotulo: "Valor" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Valor" className="justify-end" />,
          cell: ({ row }) => <div className="text-right tabular-nums">{formatarReais(row.original.valor)}</div>,
          sortFn: "valorExato",
          enableGlobalFilter: false,
        }),
        c.accessor((l) => l.motivo ?? l.situacao, {
          id: "situacao",
          meta: { rotulo: "Situação" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Situação" />,
          cell: ({ row }) => <Situacao linha={row.original} podeEnviar={podeEnviar} />,
        }),
      ]),
    [nomeDoApp, podeEnviar],
  );

  return (
    <div className="flex flex-col gap-3">
      {podeEnviar && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <ConfirmarEnvio
            escolha={{ chaves: escolhidas.map((l) => l.chave) }}
            nomeDoApp={nomeDoApp}
            rotulo={escolhidas.length > 0 ? `Enviar ${escolhidas.length} ao Omie` : "Enviar ao Omie"}
          />
          <span className="text-muted-foreground">Marque os títulos na tabela. Os bloqueados ficam de fora, com o motivo.</span>
        </div>
      )}
      <DataTable
        columns={colunas}
        data={linhas}
        getRowId={(l) => l.chave}
        selecionavel={podeEnviar}
        aoMudarSelecao={setEscolhidas}
        busca={{ placeholder: "Buscar fornecedor, item, nº…" }}
        tamanhoPagina={50}
        densidade="compacta"
        vazio="Nenhum título nesta lista. Troque o filtro acima para ver os outros."
      />
    </div>
  );
}

function Situacao({ linha, podeEnviar }: { linha: LinhaDaFila; podeEnviar: boolean }) {
  return (
    <div className="flex min-w-48 flex-col items-start gap-1 text-xs">
      {linha.situacao === "erro" ? (
        <Status tom="erro">Erro no envio</Status>
      ) : linha.situacao === "mudou" ? (
        <Status tom="info">Mudou no ProDoctor</Status>
      ) : linha.motivo ? (
        <Status tom="atencao">Bloqueada</Status>
      ) : (
        <Status tom="sucesso">Pronta</Status>
      )}
      {linha.motivo && <span className="text-muted-foreground">{linha.motivo}</span>}
      {linha.erro && <span className="text-destructive">{linha.erro}</span>}
      {linha.diferencas.length > 0 && (
        <ul className="text-muted-foreground">
          {linha.diferencas.map((d) => (
            <li key={d.campo}>
              {d.campo}: <s>{d.antes}</s> → <b className="text-foreground">{d.depois}</b>
            </li>
          ))}
        </ul>
      )}
      {linha.situacao === "mudou" && podeEnviar && <Cancelar linha={linha} />}
    </div>
  );
}

/** Excluir (a pagar) ou cancelar (a receber) no Omie não tem volta: pede confirmação. */
function Cancelar({ linha }: { linha: LinhaDaFila }) {
  const [aberto, setAberto] = useState(false);
  const verbo = linha.natureza === "pagar" ? "Excluir" : "Cancelar";
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 px-2 text-xs">
          {verbo} no Omie
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={cancelarTituloNoOmie} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{verbo} o título no Omie?</DialogTitle>
            <DialogDescription>
              {linha.cliente}, {formatarReais(linha.valor)}. O título {linha.natureza === "pagar" ? "é excluído" : "é cancelado"} no Omie e
              não volta para a fila. Não dá para desfazer pelo Hub. Fica no log de auditoria com o seu usuário.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="chave" value={linha.chave} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Voltar
              </Button>
            </DialogClose>
            <BotaoDeEnvio variant="destructive">{verbo} no Omie</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
