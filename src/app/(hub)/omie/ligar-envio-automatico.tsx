"use client";

import { useId, useRef, useState, useTransition } from "react";
import { formatarReais } from "@/dominio/formatar-reais";
import { avisosPorToast, BotaoDeEnvio, executarAcao, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { definirEnvioAutomatico, prepararEnvioEmMassa, type PreparoEmMassa } from "./acoes";
import { TextoDoPerfil } from "./perfil-do-envio";

/** A chave do automático de um app (issue 57). Ligar mostra antes quanto vai de uma vez; desligar é direto. */
export function LigarEnvioAutomatico({
  app,
  nome,
  ligado,
  envioLigado,
  podeMudar,
}: {
  app: string;
  nome: string;
  ligado: boolean;
  envioLigado: boolean;
  podeMudar: boolean;
}) {
  const id = useId();
  const [mudando, iniciar] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [preparo, setPreparo] = useState<PreparoEmMassa | null>(null);
  const abertura = useRef(0);

  const desligar = () => {
    const formulario = new FormData();
    formulario.set("app", app);
    formulario.set("ligado", "nao");
    iniciar(() => executarAcao(definirEnvioAutomatico, formulario, avisosPorToast));
  };

  const abrir = async () => {
    const esta = ++abertura.current;
    setPreparo(null);
    setAberto(true);
    let resposta: PreparoEmMassa;
    try {
      resposta = await prepararEnvioEmMassa("receber", "todas", app);
    } catch {
      resposta = { ok: false, erro: "Não foi possível ler as contas prontas agora." };
    }
    if (esta === abertura.current) setPreparo(resposta);
  };

  return (
    <>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={id}>Enviar as contas a receber sozinho</FieldLabel>
          <FieldDescription id={`${id}-ajuda`}>
            {ligado && !envioLigado
              ? "Parado, porque o envio acima está desligado."
              : ligado
                ? "A conta pronta vai ao Omie depois de cada busca no ProDoctor."
                : "Hoje cada conta só vai quando alguém envia. As contas a pagar ainda não têm envio automático."}
          </FieldDescription>
        </FieldContent>
        <Switch
          id={id}
          checked={ligado}
          disabled={!podeMudar || mudando}
          aria-describedby={`${id}-ajuda`}
          onCheckedChange={(valor) => (valor ? void abrir() : desligar())}
        />
      </Field>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ligar o automático de {nome}</DialogTitle>
            <DialogDescription>
              As contas a receber prontas vão ao Omie sem ninguém clicar. As que já estão prontas começam a ir em até 15 minutos.
            </DialogDescription>
          </DialogHeader>
          {preparo === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Lendo as contas prontas…
            </p>
          ) : (
            <FormularioDeAcao acao={definirEnvioAutomatico} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4 text-sm">
              <input type="hidden" name="app" value={app} />
              <input type="hidden" name="ligado" value="sim" />
              {preparo.ok ? (
                <>
                  <p>
                    Prontas agora: <b className="tabular-nums">{preparo.resumo.titulos}</b>{" "}
                    {preparo.resumo.titulos === 1 ? "título" : "títulos"}, total{" "}
                    <b className="tabular-nums">{formatarReais(preparo.resumo.total)}</b>.
                  </p>
                  <TextoDoPerfil perfil={preparo.perfil} />
                </>
              ) : (
                <p>{preparo.erro}</p>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="ghost">
                    Cancelar
                  </Button>
                </DialogClose>
                <BotaoDeEnvio>Ligar o automático</BotaoDeEnvio>
              </DialogFooter>
            </FormularioDeAcao>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
