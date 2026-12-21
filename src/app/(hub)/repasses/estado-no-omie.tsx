"use client";

import { useState } from "react";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Status, type Tom } from "@/components/status";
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
import type { EstadoDoRepasse, LeituraDoRepasse } from "@/omie/aprovacao";
import { aprovarRepasse, devolverRepasse, enviarRepasseAoOmie } from "./acoes";

/** Um repasse de um médico numa unidade, já pronto para a tela: só texto, montado no servidor. */
export type RepasseNaLinha = {
  chave: string;
  /** "Stella" ou "Sabin". */
  unidade: string;
  /** Texto exato, para o banco conferir que é o mesmo valor que a pessoa viu. */
  valor: string;
  valorTexto: string;
  leitura: LeituraDoRepasse;
  /** "Aprovado por Raíssa em 25/01" ou "Devolvido por …". */
  decisao: string | null;
};

const TOM: Record<EstadoDoRepasse, Tom> = {
  pendente: "info",
  devolvido: "erro",
  aprovado: "sucesso",
  bloqueado: "atencao",
  enviado: "info",
  pago: "sucesso",
  cancelado: "neutro",
  mudou: "atencao",
};

function Campos({ r }: { r: RepasseNaLinha }) {
  return (
    <>
      <input type="hidden" name="chave" value={r.chave} />
      <input type="hidden" name="valor" value={r.valor} />
    </>
  );
}

function Devolver({ r, nome }: { r: RepasseNaLinha; nome: string }) {
  const [aberto, setAberto] = useState(false);
  // Controlado: o React limpa campos não controlados depois da action, e o texto se perderia num erro.
  const [motivo, setMotivo] = useState("");
  const id = `motivo-${r.chave}`;
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) setMotivo("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Devolver o repasse de ${nome} na ${r.unidade}`}>
          Devolver
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={devolverRepasse} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Devolver repasse</DialogTitle>
            <DialogDescription>
              {nome}, {r.unidade}, {r.valorTexto}. O repasse não vai ao Omie até ser aprovado; o motivo fica na auditoria.
            </DialogDescription>
          </DialogHeader>
          <Campos r={r} />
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

function Enviar({ r, nome }: { r: RepasseNaLinha; nome: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Enviar ao Omie o repasse de ${nome} na ${r.unidade}`}>
          Enviar ao Omie
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={enviarRepasseAoOmie} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Enviar repasse ao Omie</DialogTitle>
            <DialogDescription>
              Cria uma conta a pagar no app {r.unidade} do Omie, de {r.valorTexto}, para {nome}. O Hub relê o valor no banco
              na hora: se mudou desde a aprovação, não envia.
            </DialogDescription>
          </DialogHeader>
          <Campos r={r} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio>Enviar</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/**
 * O estado de cada repasse do médico no Omie (issue 51), um por unidade, com os botões de quem pode: Aprovar e Devolver
 * para `aprovar_despesa`, Enviar para `enviar_omie`.
 */
export function EstadoNoOmie({
  nome,
  repasses,
  podeAprovar,
  podeEnviar,
  variasUnidades,
}: {
  nome: string;
  repasses: RepasseNaLinha[];
  podeAprovar: boolean;
  podeEnviar: boolean;
  variasUnidades: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      {repasses.map((r) => (
        <div key={r.chave} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {variasUnidades && <span className="text-xs text-muted-foreground">{r.unidade}</span>}
            <Status tom={TOM[r.leitura.estado]}>{r.leitura.rotulo}</Status>
            {podeAprovar && r.leitura.aprovavel && (
              <>
                <FormularioDeAcao acao={aprovarRepasse}>
                  <Campos r={r} />
                  <BotaoDeEnvio variant="outline" size="sm" aria-label={`Aprovar o repasse de ${nome} na ${r.unidade}, ${r.valorTexto}`}>
                    Aprovar
                  </BotaoDeEnvio>
                </FormularioDeAcao>
                <Devolver r={r} nome={nome} />
              </>
            )}
            {podeEnviar && r.leitura.enviavel && <Enviar r={r} nome={nome} />}
            {/* O comprovante anexado no título no Omie, numa aba nova (issue 28). */}
            {r.leitura.estado === "pago" && (
              <a
                href={`/omie/comprovante?chave=${encodeURIComponent(r.chave)}`}
                target="_blank"
                rel="noopener"
                className="text-xs underline underline-offset-4"
                aria-label={`Comprovante do Omie do repasse de ${nome} na ${r.unidade}`}
              >
                Comprovante
              </a>
            )}
          </div>
          {(r.leitura.detalhe || r.decisao) && (
            <p className="max-w-xs text-xs text-muted-foreground">{[r.leitura.detalhe, r.decisao].filter(Boolean).join(" · ")}</p>
          )}
        </div>
      ))}
    </div>
  );
}
