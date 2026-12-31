"use client";

import { useMemo, useState } from "react";
import { Link2, Undo2 } from "lucide-react";
import { cn } from "cn";
import { colunasDe, DadoDoCartao, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { aceitarSugestoes, conciliarLinha, desfazerConciliacao, ignorarLinha } from "./acoes";

/**
 * A conciliação no layout do finora (29/12/2026): cada pendência numa linha de três colunas — o extrato, as ações no
 * meio e a sugestão do Hub — e as resolvidas numa tabela. Tudo já em texto, montado no servidor.
 */
export type ContaNaTela = {
  id: string;
  nome: string;
  numero: string;
  descricao: string;
  dataTexto: string;
  valorTexto: string;
  situacao: string;
};

type Base = { id: string; dataTexto: string; historico: string; documento: string | null; valorTexto: string; entrada: boolean };

export type LinhaPendente = Base & {
  sugestao: (ContaNaTela & { confianca: "alta" | "media"; motivo: string }) | null;
  alternativas: ContaNaTela[];
};
export type LinhaResolvida = Base & { par: ContaNaTela | null; motivo: string | null; quem: string; quando: string; noOmie: boolean; deArquivo: boolean };

/** O valor numa etiqueta: oliva para entrada, rosa para saída (o `.amount` do finora). */
function Valor({ texto, entrada }: { texto: string; entrada: boolean }) {
  return (
    <span className={cn("em-tile shrink-0 rounded-[10px] px-2.5 py-1 font-heading text-base font-semibold whitespace-nowrap tabular-nums", entrada ? "bg-tile-olive" : "bg-tile-pink")}>
      <span className="sr-only">{entrada ? "Entrada de " : "Saída de "}</span>
      {entrada ? "" : "−"}
      {texto}
    </span>
  );
}

function Conciliar({ linha, conta, rotulo = "Conciliar", secundario = false }: { linha: string; conta: string; rotulo?: string; secundario?: boolean }) {
  return (
    <FormularioDeAcao acao={conciliarLinha}>
      <input type="hidden" name="linha" value={linha} />
      <input type="hidden" name="conta" value={conta} />
      <BotaoDeEnvio size={secundario ? "sm" : "default"} variant={secundario ? "outline" : "default"} className="w-full">
        <Link2 data-icon="inline-start" aria-hidden />
        {rotulo}
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

/** As contas com o mesmo valor e sentido: o banco só aceita par com valor igual. */
function BuscarConta({ l }: { l: LinhaPendente }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {l.sugestao ? "Outra conta" : "Buscar conta"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Buscar conta</DialogTitle>
          <DialogDescription>
            <b className="text-foreground">{l.historico}</b> · {l.dataTexto} · {l.entrada ? "" : "−"}
            {l.valorTexto}. Aparecem as contas do Hub com o mesmo valor, ainda sem conciliação.
          </DialogDescription>
        </DialogHeader>
        {l.alternativas.length === 0 ? (
          <p className="rounded-xl bg-muted p-4 text-sm">
            Nenhuma conta do Hub tem este valor no período. Se a conta ainda não foi lançada, deixe a linha pendente; se
            não precisa de conta (transferência entre contas da clínica, aplicação), ignore com o motivo.
          </p>
        ) : (
          <div className="max-h-[50vh] overflow-y-auto">
            <ItemGroup className="gap-2">
              {l.alternativas.map((c) => (
                <Item key={c.id} variant="outline" role="listitem">
                  <ItemContent>
                    <ItemTitle>{c.nome || "Sem nome"}</ItemTitle>
                    <ItemDescription className="line-clamp-none">
                      {c.descricao} · nº {c.numero} · {c.situacao.toLowerCase()} {c.dataTexto}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <span className="tabular-nums">{c.valorTexto}</span>
                    <Conciliar linha={l.id} conta={c.id} rotulo="Escolher" secundario />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Ignorar({ l }: { l: LinhaPendente }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const campo = `motivo-${l.id}`;
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) setMotivo("");
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Ignorar…
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={ignorarLinha} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Ignorar esta linha</DialogTitle>
            <DialogDescription>
              Para movimentação que não tem conta no Hub. O motivo vai para a auditoria e dá para desfazer depois.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="linha" value={l.id} />
          <Field>
            <FieldLabel htmlFor={campo}>Motivo</FieldLabel>
            <Textarea id={campo} name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} required />
            <FieldDescription>
              {l.dataTexto} · {l.historico} · {l.entrada ? "" : "−"}
              {l.valorTexto}
            </FieldDescription>
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={motivo.trim() === ""}>
              Ignorar linha
            </BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Só as sugestões certas (`sugerirPares`), e dá para desfazer linha por linha em Conciliadas. */
export function AceitarSugestoes({ pares }: { pares: { linha: string; conta: string }[] }) {
  const n = pares.length;
  return (
    <FormularioDeAcao acao={aceitarSugestoes} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-accent px-4 py-2 text-sm">
      <input type="hidden" name="pares" value={JSON.stringify(pares)} />
      <span>
        <b className="font-medium">{n === 1 ? "1 linha tem sugestão certa." : `${n} linhas têm sugestão certa.`}</b>{" "}
        <span className="text-muted-foreground">Dá para desfazer depois, em Conciliadas.</span>
      </span>
      <BotaoDeEnvio size="sm">{n === 1 ? "Conciliar" : `Conciliar as ${n}`}</BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

export function ListaDePendentes({ linhas, podeConciliar }: { linhas: LinhaPendente[]; podeConciliar: boolean }) {
  return (
    <ul className="flex flex-col gap-3">
      {linhas.map((l) => (
        <li key={l.id} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)]">
          {/* O extrato */}
          <div className="flex min-w-0 items-start justify-between gap-2.5 rounded-[18px] bg-card p-3.5">
            <div className="min-w-0">
              <small className="block text-xs text-muted-foreground">{l.dataTexto} · extrato</small>
              <b className="block break-words">
                {l.historico}
              </b>
              {l.documento && <small className="block break-words text-xs text-muted-foreground">Documento {l.documento}</small>}
            </div>
            <Valor texto={l.valorTexto} entrada={l.entrada} />
          </div>

          {/* As ações */}
          {podeConciliar ? (
            <div className="flex flex-col justify-center gap-1.5 max-md:flex-row max-md:flex-wrap max-md:items-center">
              {l.sugestao && <Conciliar linha={l.id} conta={l.sugestao.id} />}
              <BuscarConta l={l} />
              <Ignorar l={l} />
            </div>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* A sugestão do Hub */}
          {l.sugestao ? (
            <div className="em-tile flex min-w-0 items-start justify-between gap-2.5 rounded-[18px] bg-tile-yellow p-3.5">
              <div className="min-w-0">
                <small className="block text-xs opacity-75">
                  {l.sugestao.confianca === "alta" ? "Sugestão certa" : "Sugestão provável"} · {l.sugestao.situacao.toLowerCase()} {l.sugestao.dataTexto}
                </small>
                <b className="block break-words">
                  {l.sugestao.descricao || `Conta nº ${l.sugestao.numero}`}
                </b>
                <small className="block break-words text-xs opacity-75">
                  {l.sugestao.nome || "Sem nome"} · {l.sugestao.motivo}
                </small>
              </div>
              <b className="shrink-0 font-heading whitespace-nowrap tabular-nums">
                {l.entrada ? "" : "−"}
                {l.sugestao.valorTexto}
              </b>
            </div>
          ) : (
            <div className="grid place-content-center rounded-[18px] border-[1.5px] border-dashed border-foreground/40 p-3.5 text-center text-sm text-muted-foreground">
              {l.alternativas.length > 0
                ? `${l.alternativas.length === 1 ? "1 conta tem" : `${l.alternativas.length} contas têm`} este valor, longe da data. Veja em “Buscar conta”.`
                : "Nenhuma conta compatível no Hub"}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** O par, ou o motivo de ter sido ignorada, e embaixo quem resolveu e quando. */
function Resolucao({ l }: { l: LinhaResolvida }) {
  return (
    <div className="whitespace-normal">
      {l.par ? l.par.descricao || `Conta nº ${l.par.numero}` : l.motivo}
      {l.par?.nome && <span className="block text-xs text-muted-foreground">{l.par.nome}</span>}
      <span className="block text-xs text-muted-foreground">
        {l.quem}, {l.quando}
        {l.par && !l.noOmie && !l.deArquivo && " · ainda não marcada no Omie"}
      </span>
    </div>
  );
}

function Desfazer({ l }: { l: LinhaResolvida }) {
  return (
    <FormularioDeAcao acao={desfazerConciliacao}>
      <input type="hidden" name="linha" value={l.id} />
      <BotaoDeEnvio size="sm" variant="outline" aria-label={`Desfazer: ${l.historico}, ${l.valorTexto}`}>
        <Undo2 data-icon="inline-start" aria-hidden />
        Desfazer
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

const c = colunasDe<LinhaResolvida>();

export function TabelaDeResolvidas({ linhas, ignoradas, podeConciliar }: { linhas: LinhaResolvida[]; ignoradas: boolean; podeConciliar: boolean }) {
  const colunas = useMemo(
    () =>
      c.columns([
        c.accessor("dataTexto", { header: "Data", cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, enableSorting: false }),
        c.accessor("historico", {
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Histórico do banco" />,
          cell: ({ getValue }) => <span className="whitespace-normal">{getValue()}</span>,
        }),
        c.accessor((l) => [l.par?.descricao, l.par?.nome, l.par?.numero, l.motivo].filter(Boolean).join(" "), {
          id: "resolucao",
          header: ignoradas ? "Motivo" : "Conta no Hub",
          cell: ({ row }) => <Resolucao l={row.original} />,
          enableSorting: false,
        }),
        c.accessor("valorTexto", {
          header: "Valor",
          meta: { alinhar: "direita" },
          cell: ({ row }) => <Valor texto={row.original.valorTexto} entrada={row.original.entrada} />,
          enableSorting: false,
        }),
        c.display({
          id: "acao",
          meta: { alinhar: "direita" },
          header: () => <span className="sr-only">Ação</span>,
          cell: ({ row }) => (podeConciliar && !row.original.noOmie ? <Desfazer l={row.original} /> : null),
        }),
      ]),
    [ignoradas, podeConciliar],
  );
  return (
    <DataTable
      columns={colunas}
      data={linhas}
      getRowId={(l) => l.id}
      busca={{ placeholder: ignoradas ? "Buscar por histórico ou motivo" : "Buscar por histórico ou conta" }}
      tamanhoPagina={25}
      vazio={ignoradas ? "Nenhuma linha ignorada neste mês." : "Nenhuma linha conciliada neste mês."}
      cartao={(l) => (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-medium">{l.historico}</span>
            <Valor texto={l.valorTexto} entrada={l.entrada} />
          </div>
          <DadoDoCartao rotulo="Data">{l.dataTexto}</DadoDoCartao>
          <DadoDoCartao rotulo={ignoradas ? "Motivo" : "Conta no Hub"}>
            <Resolucao l={l} />
          </DadoDoCartao>
          {podeConciliar && !l.noOmie && <Desfazer l={l} />}
        </div>
      )}
    />
  );
}
