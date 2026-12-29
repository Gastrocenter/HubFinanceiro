"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, Search, Sparkles, Undo2, X } from "lucide-react";
import { cn } from "cn";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { aceitarSugestoes, conciliarLinha, desfazerConciliacao, ignorarLinha } from "./acoes";

/** Tudo já em texto, montado no servidor: o cliente não faz conta com dinheiro. */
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

function Valor({ texto, entrada }: { texto: string; entrada: boolean }) {
  const Icone = entrada ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className={cn("inline-flex items-center gap-1 font-heading text-lg font-semibold whitespace-nowrap tabular-nums", entrada ? "text-tile-alta" : "text-foreground")}>
      <Icone className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{entrada ? "Entrada de" : "Saída de"}</span>
      {texto}
    </span>
  );
}

/** O lado do banco: o que veio no extrato. */
function LadoDoExtrato({ l }: { l: Base }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm text-muted-foreground tabular-nums">{l.dataTexto}</span>
        <Valor texto={l.valorTexto} entrada={l.entrada} />
      </div>
      <p className="font-medium break-words">{l.historico}</p>
      {l.documento && <p className="text-xs text-muted-foreground">Documento {l.documento}</p>}
    </div>
  );
}

function ResumoDaConta({ c }: { c: ContaNaTela }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-sm">
      <p className="font-medium break-words">{c.nome || "Sem nome"}</p>
      <p className="text-muted-foreground break-words">
        {c.descricao}
        {c.descricao && " · "}nº {c.numero}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {c.situacao} em {c.dataTexto} · {c.valorTexto}
      </p>
    </div>
  );
}

function Conciliar({ linha, conta, rotulo = "Conciliar", variante = "default" }: { linha: string; conta: string; rotulo?: string; variante?: "default" | "outline" }) {
  return (
    <FormularioDeAcao acao={conciliarLinha}>
      <input type="hidden" name="linha" value={linha} />
      <input type="hidden" name="conta" value={conta} />
      <BotaoDeEnvio size="sm" variant={variante}>
        <Check data-icon="inline-start" aria-hidden />
        {rotulo}
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

/** As outras contas do mesmo valor e sentido: o banco só aceita par com valor igual. */
function BuscarOutra({ l }: { l: LinhaPendente }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Search data-icon="inline-start" aria-hidden />
          {l.sugestao ? "Outra conta" : "Buscar conta"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Escolher a conta desta linha</DialogTitle>
          <DialogDescription>
            {l.dataTexto} · {l.historico} · {l.valorTexto}. Aparecem só as contas com o mesmo valor e sentido, ainda sem
            conciliação.
          </DialogDescription>
        </DialogHeader>
        {l.alternativas.length === 0 ? (
          <p className="rounded-xl bg-muted p-4 text-sm">
            Nenhuma conta do Hub tem este valor no período. Se a movimentação é de várias contas juntas, ou se a conta ainda
            não foi lançada, deixe a linha pendente; se não precisa de conta (tarifa já lançada no Omie, transferência entre
            contas), ignore com o motivo.
          </p>
        ) : (
          <ul className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
            {l.alternativas.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3">
                <ResumoDaConta c={c} />
                <Conciliar linha={l.id} conta={c.id} rotulo="Escolher" variante="outline" />
              </li>
            ))}
          </ul>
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
        <Button variant="ghost" size="sm">
          <X data-icon="inline-start" aria-hidden />
          Ignorar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={ignorarLinha} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Ignorar esta linha</DialogTitle>
            <DialogDescription>
              Para movimentação que não tem conta no Hub, como transferência entre contas da clínica ou aplicação. O motivo
              vai para a auditoria e dá para desfazer depois.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="linha" value={l.id} />
          <Field>
            <FieldLabel htmlFor={campo}>Motivo</FieldLabel>
            <Textarea id={campo} name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} required />
            <FieldDescription>
              {l.dataTexto} · {l.historico} · {l.valorTexto}
            </FieldDescription>
          </Field>
          <DialogFooter>
            <BotaoDeEnvio disabled={motivo.trim() === ""}>Ignorar linha</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

export function AceitarSugestoes({ pares }: { pares: { linha: string; conta: string }[] }) {
  if (pares.length === 0) return null;
  return (
    <FormularioDeAcao acao={aceitarSugestoes}>
      <input type="hidden" name="pares" value={JSON.stringify(pares)} />
      <BotaoDeEnvio>
        <Sparkles data-icon="inline-start" aria-hidden />
        {pares.length === 1 ? "Aceitar 1 sugestão certa" : `Aceitar ${pares.length} sugestões certas`}
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

export function ListaDePendentes({ linhas, podeConciliar }: { linhas: LinhaPendente[]; podeConciliar: boolean }) {
  return (
    <ul className="flex flex-col gap-3">
      {linhas.map((l) => (
        <li key={l.id} className="grid gap-4 rounded-[1.25rem] bg-card p-4 md:grid-cols-2 md:gap-6 sm:p-[1.125rem]">
          <LadoDoExtrato l={l} />
          <div className="flex min-w-0 flex-col gap-3 border-t pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-6">
            {l.sugestao ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Status tom={l.sugestao.confianca === "alta" ? "sucesso" : "info"}>
                    {l.sugestao.confianca === "alta" ? "Sugestão certa" : "Sugestão provável"}
                  </Status>
                  <span className="text-xs text-muted-foreground">{l.sugestao.motivo}</span>
                </div>
                <ResumoDaConta c={l.sugestao} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {l.alternativas.length > 0
                  ? `Sem sugestão: ${l.alternativas.length === 1 ? "1 conta tem" : `${l.alternativas.length} contas têm`} este valor, mas longe da data ou já sugerida para outra linha.`
                  : "Nenhuma conta do Hub com este valor no período."}
              </p>
            )}
            {podeConciliar && (
              <div className="flex flex-wrap items-center gap-2">
                {l.sugestao && <Conciliar linha={l.id} conta={l.sugestao.id} />}
                <BuscarOutra l={l} />
                <Ignorar l={l} />
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ListaDeResolvidas({ linhas, podeConciliar }: { linhas: LinhaResolvida[]; podeConciliar: boolean }) {
  return (
    <ul className="flex flex-col gap-3">
      {linhas.map((l) => (
        <li key={l.id} className="grid gap-4 rounded-[1.25rem] bg-card p-4 md:grid-cols-2 md:gap-6 sm:p-[1.125rem]">
          <LadoDoExtrato l={l} />
          <div className="flex min-w-0 flex-col gap-3 border-t pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-6">
            {l.par ? <ResumoDaConta c={l.par} /> : <p className="text-sm break-words">Motivo: {l.motivo}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {l.par ? "Conciliada" : "Ignorada"} por {l.quem} em {l.quando}
                {l.par && (l.noOmie ? " · marcada no Omie" : " · ainda não marcada no Omie")}
              </span>
              {podeConciliar && !l.noOmie && (
                <FormularioDeAcao acao={desfazerConciliacao}>
                  <input type="hidden" name="linha" value={l.id} />
                  <BotaoDeEnvio size="sm" variant="ghost">
                    <Undo2 data-icon="inline-start" aria-hidden />
                    Desfazer
                  </BotaoDeEnvio>
                </FormularioDeAcao>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
