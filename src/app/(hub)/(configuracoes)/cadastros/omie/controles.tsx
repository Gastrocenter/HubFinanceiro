"use client";

import { useId, useState, useTransition } from "react";
import type { ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { avisosPorToast, BotaoDeEnvio, executarAcao, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { Switch } from "@/components/ui/switch";
import { definirDataDeCorte, definirEnvioLigado } from "@/app/(hub)/omie/acoes";

const formulario = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

/**
 * O envio de um app. Desligar e ligar são diretos, menos ligar com o automático já ligado: aí as contas prontas começam a
 * ir sem ninguém clicar, e a pessoa confirma antes.
 */
export function ChaveDoEnvio({ app, nome, ligado, automatico, podeMudar }: { app: string; nome: string; ligado: boolean; automatico: boolean; podeMudar: boolean }) {
  const id = useId();
  const [confirmando, setConfirmando] = useState(false);
  const [mudando, iniciar] = useTransition();
  const mudar = (valor: boolean) => iniciar(() => executarAcao(definirEnvioLigado, formulario({ app, ligado: valor ? "sim" : "nao" }), avisosPorToast));
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>Enviar contas ao Omie</FieldLabel>
        <FieldDescription id={`${id}-ajuda`}>
          {ligado ? "O botão de enviar aparece em Contas a pagar e a receber." : "Nenhuma conta vai ao Omie, nem pelo botão nem pelo automático."}
        </FieldDescription>
      </FieldContent>
      <Switch
        id={id}
        checked={ligado}
        disabled={!podeMudar || mudando}
        aria-describedby={`${id}-ajuda`}
        onCheckedChange={(valor) => (valor && automatico ? setConfirmando(true) : mudar(valor))}
      />
      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ligar o envio de {nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              O automático deste app já está ligado. As contas prontas começam a ir ao Omie em até 15 minutos, sem ninguém clicar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button
              onClick={() => {
                setConfirmando(false);
                mudar(true);
              }}
            >
              Ligar o envio
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Field>
  );
}

/** Uma escolha entre os cadastros do Omie (departamento, conta corrente). Escolher já salva, e o aviso confirma. */
export function EscolhaDoOmie({
  acao,
  unidade,
  natureza,
  rotulo,
  ajuda,
  opcoes,
  atual,
  erro,
}: {
  acao: (f: FormData) => Promise<ResultadoDeAcao>;
  unidade: string;
  /** Só na conta corrente: a de pagamento ou a de recebimento. */
  natureza?: "pagar" | "receber";
  rotulo: string;
  ajuda: string;
  opcoes: { codigo: string; nome: string }[];
  /** Null quando nada foi escolhido, ou quando o escolhido não existe mais no Omie. */
  atual: string | null;
  erro: string | null;
}) {
  const id = useId();
  const [mudando, iniciar] = useTransition();
  return (
    <Field data-invalid={erro ? true : undefined}>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      {opcoes.length > 0 && (
        <Select value={atual ?? ""} disabled={mudando} onValueChange={(codigo) => codigo && iniciar(() => executarAcao(acao, formulario({ unidade, codigo, ...(natureza ? { natureza } : {}) }), avisosPorToast))}>
          <SelectTrigger id={id} className="w-full" aria-invalid={erro ? true : undefined} aria-describedby={`${id}-ajuda`}>
            <SelectValue placeholder="Escolher">{opcoes.find((o) => o.codigo === atual)?.nome}</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper">
            {opcoes.map((o) => (
              <SelectItem key={o.codigo} value={o.codigo}>
                {o.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <FieldDescription id={`${id}-ajuda`} className={erro ? "text-destructive" : undefined}>
        {erro ?? ajuda}
      </FieldDescription>
    </Field>
  );
}

/** Um ano para trás e um para a frente, mais o mês escolhido se ficar fora disso. */
function mesesParaEscolher(atual: string | null): string[] {
  const hoje = new Date();
  const meses = Array.from({ length: 25 }, (_, i) => {
    const m = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth() - 12 + i, 1));
    return m.toISOString().slice(0, 7);
  });
  return atual && !meses.includes(atual) ? [...meses, atual].sort() : meses;
}

/** O mês do corte muda quais contas já pagas vão ao Omie: por isso tem janela própria, com a consequência escrita. */
export function MudarCorte({ app, nome, mes }: { app: string; nome: string; mes: string | null }) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [escolhido, setEscolhido] = useState(mes ?? "");
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) setEscolhido(mes ?? "");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`${mes ? "Mudar" : "Escolher"} o mês do corte de ${nome}`}>
          {mes ? "Mudar" : "Escolher"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={definirDataDeCorte} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Mês de começo no Omie, em {nome}</DialogTitle>
            <DialogDescription>
              A conta já paga no ProDoctor também vai ao Omie se vencer deste mês em diante. Antes dele, só vai a que está em aberto. A conta aparece como
              paga com a baixa do Omie ou a do ProDoctor, em qualquer mês.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="app" value={app} />
          <Field>
            <FieldLabel htmlFor={id}>Mês</FieldLabel>
            <input type="hidden" name="mes" value={escolhido} />
            <Select value={escolhido} onValueChange={setEscolhido}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue placeholder="Escolher o mês" />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-72">
                {mesesParaEscolher(mes).map((m) => (
                  <SelectItem key={m} value={m}>
                    {rotuloDoMes(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DialogFooter>
            {mes && (
              <BotaoDeEnvio name="tirar" value="sim" variant="ghost" className="sm:mr-auto">
                Voltar tudo ao ProDoctor
              </BotaoDeEnvio>
            )}
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={escolhido === "" || escolhido === mes}>Salvar o mês</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
