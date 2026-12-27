"use client";

import { useRef, useState } from "react";
import { formatarReais } from "@/dominio/formatar-reais";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { definirEnvioAutomatico, prepararEnvioEmMassa, type PreparoEmMassa } from "./acoes";
import { TextoDoPerfil } from "./perfil-do-envio";

/** A chave do automático de um app (issue 57). Ligar mostra antes quanto vai de uma vez; desligar é direto. */
export function LigarEnvioAutomatico({ app, nome, ligado }: { app: string; nome: string; ligado: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [preparo, setPreparo] = useState<PreparoEmMassa | null>(null);
  const abertura = useRef(0);

  if (ligado) {
    return (
      <FormularioDeAcao acao={definirEnvioAutomatico}>
        <input type="hidden" name="app" value={app} />
        <BotaoDeEnvio name="ligado" value="nao" size="sm" variant="outline">
          Desligar o automático
        </BotaoDeEnvio>
      </FormularioDeAcao>
    );
  }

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
      <Button size="sm" variant="outline" onClick={abrir}>
        Ligar o automático
      </Button>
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
