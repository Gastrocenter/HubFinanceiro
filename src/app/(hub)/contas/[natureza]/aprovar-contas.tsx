"use client";

import { useState } from "react";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatarReais } from "@/dominio/formatar-reais";
import { somarValores } from "@/dominio/valor";
import { aprovarContas, devolverConta } from "./acoes";

/**
 * Aprovar e devolver contas a pagar no Hub (21/12/2026). A chave e o valor vão escondidos: o banco confere que o valor é
 * o mesmo que a pessoa viu. Aprovar não envia ao Omie; o envio é o botão de quem tem `enviar_omie`.
 */
export type ContaParaAprovar = { chave: string; valor: string; pessoa: string };

/** O mesmo limite do banco (`registrar_aprovacoes_omie`). */
export const MAXIMO_POR_APROVACAO = 200;

function Campos({ contas }: { contas: ContaParaAprovar[] }) {
  return contas.map((c) => (
    <span key={c.chave} hidden>
      <input type="hidden" name="chave" value={c.chave} />
      <input type="hidden" name="valor" value={c.valor} />
    </span>
  ));
}

/** Aprovar na linha: um clique, sem confirmação, como no repasse. */
export function AprovarConta({ conta }: { conta: ContaParaAprovar }) {
  return (
    <FormularioDeAcao acao={aprovarContas}>
      <Campos contas={[conta]} />
      <BotaoDeEnvio variant="outline" size="sm" aria-label={`Aprovar a conta de ${conta.pessoa}, ${formatarReais(conta.valor)}`}>
        Aprovar
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

/** Devolver com o motivo. Abre pelo menu "⋯" da linha. */
export function DevolverConta({ conta, aberto, setAberto }: { conta: ContaParaAprovar; aberto: boolean; setAberto: (v: boolean) => void }) {
  // Controlado: o React limpa campos não controlados depois da action, e o texto se perderia num erro.
  const [motivo, setMotivo] = useState("");
  const id = `motivo-${conta.chave}`;
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) setMotivo("");
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={devolverConta} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Devolver conta a pagar</DialogTitle>
            <DialogDescription>
              {conta.pessoa}, {formatarReais(conta.valor)}. A conta não vai ao Omie até ser aprovada; o motivo fica na auditoria.
            </DialogDescription>
          </DialogHeader>
          <Campos contas={[conta]} />
          <Field>
            <FieldLabel htmlFor={id}>Motivo</FieldLabel>
            <Textarea id={id} name="motivo" required maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <FieldDescription>O que precisa ser conferido ou corrigido no ProDoctor.</FieldDescription>
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={motivo.trim() === ""}>Devolver</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Aprovar as contas marcadas na tabela, com a quantidade e o total antes de confirmar. O total soma por `somarValores` os
 * valores que o banco devolveu para cada título (exceção de CODING_STANDARDS.md, como o resumo do envio).
 */
export function AprovarSelecionadas({ contas, aoConcluir }: { contas: ContaParaAprovar[]; aoConcluir?: () => void }) {
  const [aberto, setAberto] = useState(false);
  const lote = contas.slice(0, MAXIMO_POR_APROVACAO);
  const total = somarValores(lote.map((c) => c.valor));
  const nome = lote.length === 1 ? "1 conta" : `${lote.length} contas`;
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm">Aprovar · {lote.length}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao
          acao={aprovarContas}
          aoConcluir={() => {
            setAberto(false);
            aoConcluir?.();
          }}
          className="flex flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>Aprovar {nome}</DialogTitle>
            <DialogDescription>
              Total de {formatarReais(total)}. Depois de aprovadas, elas ficam prontas para enviar ao Omie; o envio é outro passo.
              {contas.length > lote.length && ` Vão as primeiras ${lote.length} de ${contas.length}; o resto, na próxima vez.`}
            </DialogDescription>
          </DialogHeader>
          <Campos contas={lote} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio>Aprovar {nome}</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
