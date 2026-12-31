"use client";

import { useRef, useState, useTransition } from "react";
import { TriangleAlert, Undo2, Upload } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { BotaoDeEnvio, ERRO_INESPERADO, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { desfazerImportacao, importarExtrato, preverExtrato } from "./acoes";
import { TAMANHO_MAXIMO, type PreviaDoArquivo } from "./previa";

const movimentos = (n: number) => `${n} ${n === 1 ? "movimento" : "movimentos"}`;

function Previa({ p }: { p: PreviaDoArquivo }) {
  const fora = [
    p.repetidos > 0 && `${movimentos(p.repetidos)} já no Hub`,
    p.futuros > 0 && `${movimentos(p.futuros)} com data futura`,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-2xl bg-muted p-4 text-sm tabular-nums">
        <dt className="text-muted-foreground">Período</dt>
        <dd className="text-right">{p.periodo}</dd>
        <dt className="text-muted-foreground">Entradas novas</dt>
        <dd className="text-right">
          {p.entradas.total} em {movimentos(p.entradas.quantos)}
        </dd>
        <dt className="text-muted-foreground">Saídas novas</dt>
        <dd className="text-right">
          {p.saidas.total} em {movimentos(p.saidas.quantos)}
        </dd>
        {fora.length > 0 && (
          <>
            <dt className="text-muted-foreground">Não entram</dt>
            <dd className="text-right">{fora.join(" e ")}</dd>
          </>
        )}
      </dl>
      {p.outraConta && (
        <Alert variant="atencao">
          <TriangleAlert aria-hidden />
          <AlertTitle>O arquivo parece ser de outra conta</AlertTitle>
          <AlertDescription>O número da conta no arquivo é diferente do cadastro no Omie. Confira antes de importar.</AlertDescription>
        </Alert>
      )}
      {p.semSaidas && (
        <Alert variant="atencao">
          <TriangleAlert aria-hidden />
          <AlertTitle>Nenhuma saída no arquivo</AlertTitle>
          <AlertDescription>Se houve pagamentos no período, o arquivo veio sem o sinal de menos. Baixe em OFX.</AlertDescription>
        </Alert>
      )}
      {p.novos === 0 && <p className="text-sm">Todos os movimentos deste arquivo já estão no Hub. Não há nada para importar.</p>}
    </div>
  );
}

/** Escolher o arquivo só mostra o que ele traz; gravar é o segundo passo. */
export function ImportarExtrato({ conta, nomeDaConta }: { conta: string; nomeDaConta: string }) {
  const [aberto, setAberto] = useState(false);
  const [previa, setPrevia] = useState<PreviaDoArquivo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lendo, iniciar] = useTransition();
  // Trocar de arquivo no meio da leitura: só vale a resposta do último.
  const pedido = useRef(0);

  const limpar = () => {
    pedido.current++;
    setPrevia(null);
    setErro(null);
  };

  function escolher(arquivo: File | undefined) {
    limpar();
    if (!arquivo) return;
    if (arquivo.size > TAMANHO_MAXIMO) {
      setErro("O arquivo é grande demais. Baixe um período menor no banco.");
      return;
    }
    const este = pedido.current;
    const formulario = new FormData();
    formulario.set("conta", conta);
    formulario.set("arquivo", arquivo);
    iniciar(async () => {
      try {
        const r = await preverExtrato(formulario);
        if (este !== pedido.current) return;
        if (r.ok) setPrevia(r.previa);
        else setErro(r.erro);
      } catch (e) {
        unstable_rethrow(e);
        if (este === pedido.current) setErro(ERRO_INESPERADO);
      }
    });
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) limpar();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Upload data-icon="inline-start" aria-hidden />
          Importar extrato
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={importarExtrato} aoConcluir={() => { setAberto(false); limpar(); }} className="flex min-w-0 flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Importar extrato</DialogTitle>
            <DialogDescription>
              Para a conta <b className="text-foreground">{nomeDaConta}</b>. Baixe o extrato no site do banco, de preferência em OFX.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="conta" value={conta} />
          <Field data-invalid={erro !== null || undefined}>
            <FieldLabel htmlFor="arquivo-do-extrato">Arquivo do banco</FieldLabel>
            <Input
              id="arquivo-do-extrato"
              name="arquivo"
              type="file"
              accept=".ofx,.csv,.txt"
              required
              aria-invalid={erro !== null || undefined}
              aria-describedby={erro ? "erro-do-extrato" : "ajuda-do-extrato"}
              onChange={(e) => escolher(e.target.files?.[0])}
            />
            {erro ? (
              <FieldError id="erro-do-extrato">{erro}</FieldError>
            ) : (
              <FieldDescription id="ajuda-do-extrato">
                OFX ou CSV com data, histórico e valor. O nome e o CPF de quem fez um Pix para a clínica não são guardados.
              </FieldDescription>
            )}
          </Field>
          <div aria-live="polite">
            {lendo ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Lendo o arquivo…
              </p>
            ) : (
              previa && <Previa p={previa} />
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={lendo || !previa || previa.novos === 0}>
              {previa && previa.novos > 0 ? `Importar ${movimentos(previa.novos)}` : "Importar"}
            </BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** De onde veio o extrato, e a volta para quem importou o arquivo errado. */
export function UltimaImportacao({ leitura, texto, podeDesfazer }: { leitura: string; texto: string; podeDesfazer: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <span>{texto}</span>
      {podeDesfazer && (
        <AlertDialog open={aberto} onOpenChange={setAberto}>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="ghost">
              <Undo2 data-icon="inline-start" aria-hidden />
              Desfazer importação
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <FormularioDeAcao acao={desfazerImportacao} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
              <AlertDialogHeader>
                <AlertDialogTitle>Desfazer esta importação?</AlertDialogTitle>
                <AlertDialogDescription>
                  {texto} As linhas que entraram com esse arquivo saem do extrato. Se alguma já foi conciliada ou ignorada, desfaça-a
                  antes. Dá para importar o arquivo de novo.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <input type="hidden" name="leitura" value={leitura} />
              <AlertDialogFooter>
                <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
                <BotaoDeEnvio variant="destructive">Desfazer importação</BotaoDeEnvio>
              </AlertDialogFooter>
            </FormularioDeAcao>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
