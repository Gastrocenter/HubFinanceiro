"use client";

import { useId, useRef, useState, useTransition } from "react";
import { formatarReais } from "@/dominio/formatar-reais";
import { avisosPorToast, BotaoDeEnvio, executarAcao, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { definirEnvioAutomatico, prepararAutomatico, type PreparoEmMassa } from "./acoes";
import { TextoDoPerfil } from "./perfil-do-envio";

const TEXTOS = {
  receber: {
    rotulo: "Enviar as contas a receber sozinho",
    ligado: "A conta pronta vai ao Omie depois de cada busca no ProDoctor. A vencida só vai pelo botão.",
    desligado: "Hoje cada conta só vai quando alguém envia.",
    confirmacao: "As contas a receber prontas vão ao Omie sem ninguém clicar. As que já estão prontas começam a ir em até 15 minutos. As vencidas só vão pelo botão.",
  },
  pagar: {
    rotulo: "Enviar as contas a pagar aprovadas sozinho",
    ligado: "Aprovou no Hub, a conta vai ao Omie em até 15 minutos. A taxa de cartão vai quando as vendas do dia são recebidas. A vencida só vai pelo botão.",
    desligado: "Hoje, depois de aprovar, alguém ainda precisa enviar.",
    confirmacao:
      "A conta a pagar vai ao Omie assim que for aprovada no Hub; sem aprovação, não vai. As que já estão aprovadas começam a ir em até 15 minutos. As vencidas, o repasse e a conta já paga no ProDoctor vão só pelo botão.",
  },
} as const;

/** A chave do automático de um app, a pagar ou a receber (issue 57). Ligar mostra antes quanto vai de uma vez; desligar é direto. */
export function LigarEnvioAutomatico({
  app,
  nome,
  natureza,
  ligado,
  envioLigado,
  podeMudar,
}: {
  app: string;
  nome: string;
  natureza: "pagar" | "receber";
  ligado: boolean;
  envioLigado: boolean;
  podeMudar: boolean;
}) {
  const id = useId();
  const t = TEXTOS[natureza];
  const [mudando, iniciar] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [preparo, setPreparo] = useState<PreparoEmMassa | null>(null);
  const abertura = useRef(0);

  const desligar = () => {
    const formulario = new FormData();
    formulario.set("app", app);
    formulario.set("natureza", natureza);
    formulario.set("ligado", "nao");
    iniciar(() => executarAcao(definirEnvioAutomatico, formulario, avisosPorToast));
  };

  const abrir = async () => {
    const esta = ++abertura.current;
    setPreparo(null);
    setAberto(true);
    let resposta: PreparoEmMassa;
    try {
      resposta = await prepararAutomatico(natureza, app);
    } catch {
      resposta = { ok: false, erro: "Não foi possível ler as contas prontas agora." };
    }
    if (esta === abertura.current) setPreparo(resposta);
  };

  return (
    <>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={id}>{t.rotulo}</FieldLabel>
          <FieldDescription id={`${id}-ajuda`}>
            {ligado && !envioLigado
              ? "Parado, porque o envio acima está desligado."
              : ligado
                ? t.ligado
                : t.desligado}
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
            <DialogTitle>
              Ligar o automático a {natureza} de {nome}
            </DialogTitle>
            <DialogDescription>{t.confirmacao}</DialogDescription>
          </DialogHeader>
          {preparo === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Lendo as contas prontas…
            </p>
          ) : (
            <FormularioDeAcao acao={definirEnvioAutomatico} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4 text-sm">
              <input type="hidden" name="app" value={app} />
              <input type="hidden" name="natureza" value={natureza} />
              <input type="hidden" name="ligado" value="sim" />
              {preparo.ok ? (
                <>
                  <p>
                    Vão assim que ligar: <b className="tabular-nums">{preparo.resumo.titulos}</b>{" "}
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
