"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2, Undo2 } from "lucide-react";
import { cn } from "cn";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { aceitarSugestoes, conciliarLinha, desfazerConciliacao, ignorarLinha } from "./acoes";

/**
 * A conciliação no layout do finora (29/12/2026): cada pendência numa linha de três colunas — o extrato, as ações no
 * meio e a sugestão do Hub — e os resolvidos numa tabela. Tudo já em texto, montado no servidor.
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
export type LinhaResolvida = Base & { par: ContaNaTela | null; motivo: string | null; quem: string; quando: string; noOmie: boolean };

/** Botão em pílula, como o `.btn` do finora: preto, ou creme (`alt`) para as ações secundárias. */
const PILULA = "rounded-full font-semibold";
const ALT = "bg-card text-foreground hover:bg-border";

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

export function SeletorDeConta({ contas, atual }: { contas: { chave: string; rotulo: string; href: string }[]; atual: string }) {
  const router = useRouter();
  return (
    <select
      aria-label="Conta corrente"
      value={atual}
      onChange={(e) => router.push(contas.find((c) => c.chave === e.target.value)?.href ?? "/conciliacao")}
      className="h-9 max-w-full min-w-0 rounded-full border border-border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      {contas.map((c) => (
        <option key={c.chave} value={c.chave}>
          {c.rotulo}
        </option>
      ))}
    </select>
  );
}

function Conciliar({ linha, conta, rotulo = "Conciliar", alt = false }: { linha: string; conta: string; rotulo?: string; alt?: boolean }) {
  return (
    <FormularioDeAcao acao={conciliarLinha}>
      <input type="hidden" name="linha" value={linha} />
      <input type="hidden" name="conta" value={conta} />
      <BotaoDeEnvio size={alt ? "sm" : "default"} className={cn(PILULA, "w-full", alt && ALT)}>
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
        <Button size="sm" className={cn(PILULA, ALT)}>
          Buscar conta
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
            <Table>
              <TableBody>
                {l.alternativas.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="tabular-nums">{c.dataTexto}</TableCell>
                    <TableCell className="whitespace-normal">
                      {c.nome || "Sem nome"}
                      <small className="block text-muted-foreground">
                        {c.descricao} · nº {c.numero} · {c.situacao}
                      </small>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.valorTexto}</TableCell>
                    <TableCell className="w-28 text-right">
                      <Conciliar linha={l.id} conta={c.id} rotulo="Escolher" alt />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
        <Button size="sm" className={cn(PILULA, ALT)}>
          Ignorar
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
            <BotaoDeEnvio className={PILULA} disabled={motivo.trim() === ""}>
              Ignorar linha
            </BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

export function AceitarSugestoes({ pares }: { pares: { linha: string; conta: string }[] }) {
  return (
    <FormularioDeAcao acao={aceitarSugestoes}>
      <input type="hidden" name="pares" value={JSON.stringify(pares)} />
      <BotaoDeEnvio className={PILULA} disabled={pares.length === 0} title={pares.length === 0 ? "Nenhuma sugestão certa para aceitar" : undefined}>
        <Check data-icon="inline-start" aria-hidden />
        Aceitar sugestões{pares.length > 0 && ` (${pares.length})`}
      </BotaoDeEnvio>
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
              <b className="block truncate" title={l.historico}>
                {l.historico}
              </b>
              {l.documento && <small className="block truncate text-xs text-muted-foreground">Documento {l.documento}</small>}
            </div>
            <Valor texto={l.valorTexto} entrada={l.entrada} />
          </div>

          {/* As ações */}
          {podeConciliar ? (
            <div className="flex flex-col justify-center gap-1.5 max-md:flex-row max-md:flex-wrap">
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
                <b className="block truncate" title={l.sugestao.descricao}>
                  {l.sugestao.descricao || `Conta nº ${l.sugestao.numero}`}
                </b>
                <small className="block truncate text-xs opacity-75" title={l.sugestao.motivo}>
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
                ? `${l.alternativas.length === 1 ? "1 conta tem" : `${l.alternativas.length} contas têm`} este valor, longe da data. Use Buscar conta.`
                : "Nenhuma conta compatível no Hub"}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function TabelaDeResolvidas({ linhas, podeConciliar }: { linhas: LinhaResolvida[]; podeConciliar: boolean }) {
  return (
    <section className="rounded-[1.25rem] bg-card p-4 sm:p-[1.125rem]">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Histórico do banco</TableHead>
              <TableHead>Conta no Hub</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  Nenhum registro.
                </TableCell>
              </TableRow>
            ) : (
              linhas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="tabular-nums">{l.dataTexto}</TableCell>
                  <TableCell className="whitespace-normal">{l.historico}</TableCell>
                  <TableCell className="whitespace-normal">
                    {l.par ? (
                      <>
                        {l.par.descricao || `Conta nº ${l.par.numero}`}
                        <small className="block text-muted-foreground">{l.par.nome}</small>
                      </>
                    ) : (
                      <>
                        <span className="inline-block rounded-full bg-border px-2.5 py-0.5 text-xs font-semibold">Ignorado</span>
                        <small className="block text-muted-foreground">{l.motivo}</small>
                      </>
                    )}
                    <small className="block text-muted-foreground">
                      {l.quem}, {l.quando}
                      {l.par && !l.noOmie && " · ainda não marcada no Omie"}
                    </small>
                  </TableCell>
                  <TableCell className={cn("text-right font-semibold whitespace-nowrap tabular-nums", l.entrada ? "text-tile-alta dark:text-tile-olive" : "text-tile-queda dark:text-tile-pink")}>
                    {l.entrada ? "" : "−"}
                    {l.valorTexto}
                  </TableCell>
                  <TableCell className="text-right">
                    {podeConciliar && !l.noOmie && (
                      <FormularioDeAcao acao={desfazerConciliacao}>
                        <input type="hidden" name="linha" value={l.id} />
                        <BotaoDeEnvio size="sm" className={cn(PILULA, ALT, "bg-background")}>
                          <Undo2 data-icon="inline-start" aria-hidden />
                          Desfazer
                        </BotaoDeEnvio>
                      </FormularioDeAcao>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
