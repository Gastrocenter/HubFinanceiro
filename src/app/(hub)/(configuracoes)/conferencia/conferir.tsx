"use client";

import { useState } from "react";
import type { Conferir } from "@/conferencia/tarefas";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { conferirPendencias } from "./acoes";

const LIMITE = 1000;

/** Fecha uma ou várias pendências: diz o que acontece e pede a justificativa, que vai para a auditoria. */
export function ConferirPendencias({
  ids,
  conferir,
  alvo,
  variante = "outline",
  aoConcluir,
}: {
  ids: number[];
  conferir: Conferir;
  /** O que está sendo fechado: o registro, ou "12 contas apagadas no ProDoctor". */
  alvo: string;
  variante?: "outline" | "default";
  aoConcluir?: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  // Controlado: o React limpa campos não controlados depois da action, e o texto se perderia num erro.
  const [justificativa, setJustificativa] = useState("");
  const campo = `justificativa-${ids[0]}`;

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) setJustificativa("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variante} size="sm" aria-label={`${conferir.rotulo}: ${alvo}`}>
          {conferir.rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao
          acao={conferirPendencias}
          aoConcluir={() => {
            setAberto(false);
            aoConcluir?.();
          }}
          className="flex flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>{alvo}</DialogTitle>
            <DialogDescription>{conferir.consequencia}</DialogDescription>
          </DialogHeader>
          {ids.map((id) => (
            <input key={id} type="hidden" name="id" value={id} />
          ))}
          <Field>
            <FieldLabel htmlFor={campo}>Por quê?</FieldLabel>
            <Textarea
              id={campo}
              name="justificativa"
              required
              maxLength={LIMITE}
              rows={3}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Ex.: lançamento repetido, apagado pela recepção."
              aria-describedby={`${campo}-ajuda`}
            />
            <FieldDescription id={`${campo}-ajuda`}>Fica na auditoria, com o seu nome. Não dá para desfazer.</FieldDescription>
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={justificativa.trim() === ""}>{conferir.rotulo}</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
