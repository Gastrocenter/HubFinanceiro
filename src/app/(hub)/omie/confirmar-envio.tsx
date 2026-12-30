"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { formatarReais } from "@/dominio/formatar-reais";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { enviarTitulosAoOmie, prepararEnvioAoOmie, type Preparo } from "./acoes";

/**
 * O botão "Enviar ao Omie" e a confirmação (issue 26). A confirmação é lida do banco na hora: quantos títulos e contas,
 * o total, para qual app vai cada parte e os cadastros que o envio cria. Só o que está pronto vai.
 */
export function ConfirmarEnvio({
  escolha,
  nomeDoApp,
  rotulo = "Enviar ao Omie",
  variant,
  aoConcluir,
}: {
  escolha: Parameters<typeof prepararEnvioAoOmie>[0];
  nomeDoApp: Record<string, string>;
  rotulo?: string;
  /** Na linha de uma tabela, `outline`: o botão cheio é o das marcadas. */
  variant?: React.ComponentProps<typeof Button>["variant"];
  aoConcluir?: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [preparo, setPreparo] = useState<Preparo | null>(null);
  // Só a resposta da última abertura vale: a de uma escolha anterior, atrasada, mandaria os títulos errados.
  const abertura = useRef(0);
  const vazio = (escolha.chaves?.length ?? 0) + (escolha.contas?.length ?? 0) === 0;

  const abrir = async () => {
    const esta = ++abertura.current;
    setPreparo(null);
    setAberto(true);
    let resposta: Preparo;
    try {
      resposta = await prepararEnvioAoOmie(escolha);
    } catch {
      resposta = { ok: false, erro: "O banco demorou a responder e nada foi enviado. Espere um pouco e tente de novo." };
    }
    if (esta === abertura.current) setPreparo(resposta);
  };

  return (
    <>
      <Button size="sm" variant={variant} onClick={abrir} disabled={vazio}>
        <Send data-icon="inline-start" aria-hidden />
        {rotulo}
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Enviar ao Omie</DialogTitle>
            <DialogDescription>Cada título fica no log de auditoria com o seu usuário. Reenviar não duplica.</DialogDescription>
          </DialogHeader>
          {preparo === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Lendo a fila…
            </p>
          ) : !preparo.ok ? (
            <p className="text-sm text-destructive">{preparo.erro}</p>
          ) : (
            <FormularioDeAcao
              acao={enviarTitulosAoOmie}
              aoConcluir={() => {
                setAberto(false);
                aoConcluir?.();
              }}
              className="flex flex-col gap-4 text-sm"
            >
              {preparo.chaves.map((c) => (
                <input key={c} type="hidden" name="chave" value={c} />
              ))}
              {preparo.resumo.titulos === 0 ? (
                <p>Nenhum título escolhido pode ir agora.</p>
              ) : (
                <>
                  <p>
                    <b className="tabular-nums">{preparo.resumo.titulos}</b> {preparo.resumo.titulos === 1 ? "título" : "títulos"} (
                    {preparo.resumo.contas} {preparo.resumo.contas === 1 ? "conta" : "contas"} do ProDoctor), total{" "}
                    <b className="tabular-nums">{formatarReais(preparo.resumo.total)}</b>.
                  </p>
                  <ul className="flex flex-col gap-1">
                    {preparo.resumo.porApp.map((p) => (
                      <li key={p.app} className="flex justify-between gap-4 tabular-nums">
                        <span>App {nomeDoApp[p.app] ?? p.app}</span>
                        <span>
                          {p.titulos} · {formatarReais(p.total)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {preparo.resumo.aCriar.length > 0 && (
                    <div>
                      <p className="font-medium">Cadastros que serão criados no Omie</p>
                      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                        {preparo.resumo.aCriar.map((c) => (
                          <li key={`${c.app}-${c.nome}`}>
                            {c.nome} <span className="text-xs">({nomeDoApp[c.app] ?? c.app})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
              {preparo.ignorados.length > 0 && (
                <div>
                  <p className="font-medium">Não vão agora ({preparo.ignorados.length})</p>
                  <ul className="mt-1 max-h-32 overflow-y-auto text-xs text-muted-foreground">
                    {preparo.ignorados.map((i) => (
                      <li key={i.chave}>
                        <span className="font-mono">{i.chave}</span>: {i.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="ghost">
                    Cancelar
                  </Button>
                </DialogClose>
                <BotaoDeEnvio disabled={preparo.resumo.titulos === 0}>Enviar {preparo.resumo.titulos > 0 && preparo.resumo.titulos}</BotaoDeEnvio>
              </DialogFooter>
            </FormularioDeAcao>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
