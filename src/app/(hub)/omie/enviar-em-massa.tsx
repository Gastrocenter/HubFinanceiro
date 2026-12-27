"use client";

import { useRef, useState } from "react";
import { SendHorizontal } from "lucide-react";
import type { Aba } from "@/dominio/selecao";
import { formatarReais } from "@/dominio/formatar-reais";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { enviarEmMassa, prepararEnvioEmMassa, type PreparoEmMassa } from "./acoes";
import { TextoDoPerfil } from "./perfil-do-envio";

/**
 * "Enviar todas as prontas" (issue 57): todas as contas prontas da natureza, de qualquer mês, na unidade escolhida. A
 * confirmação é lida do banco na hora; o banco recusa se a quantidade ou o total mudar até o clique.
 */
export function EnviarEmMassa({ natureza, aba, rotuloDaUnidade }: { natureza: "pagar" | "receber"; aba: Aba; rotuloDaUnidade: string }) {
  const [aberto, setAberto] = useState(false);
  const [preparo, setPreparo] = useState<PreparoEmMassa | null>(null);
  // Só a resposta da última abertura vale (issue 48).
  const abertura = useRef(0);

  const abrir = async () => {
    const esta = ++abertura.current;
    setPreparo(null);
    setAberto(true);
    let resposta: PreparoEmMassa;
    try {
      resposta = await prepararEnvioEmMassa(natureza, aba);
    } catch {
      resposta = { ok: false, erro: "O banco demorou a responder e nada foi enviado. Espere um pouco e tente de novo." };
    }
    if (esta === abertura.current) setPreparo(resposta);
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={abrir}>
        <SendHorizontal data-icon="inline-start" aria-hidden />
        Enviar todas as prontas
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Enviar todas as prontas ao Omie</DialogTitle>
            <DialogDescription>
              Contas a {natureza} de todos os meses. Unidade: {rotuloDaUnidade}. Os filtros da tabela não valem aqui.
            </DialogDescription>
          </DialogHeader>
          {preparo === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Lendo as contas prontas…
            </p>
          ) : !preparo.ok ? (
            <p className="text-sm text-destructive">{preparo.erro}</p>
          ) : (
            <FormularioDeAcao acao={enviarEmMassa} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4 text-sm">
              <input type="hidden" name="natureza" value={natureza} />
              <input type="hidden" name="aba" value={aba} />
              <input type="hidden" name="titulos" value={preparo.resumo.titulos} />
              <input type="hidden" name="total" value={preparo.resumo.total} />
              <p>
                <b className="tabular-nums">{preparo.resumo.titulos}</b> {preparo.resumo.titulos === 1 ? "título" : "títulos"} (
                {preparo.resumo.contas} {preparo.resumo.contas === 1 ? "conta" : "contas"}), total{" "}
                <b className="tabular-nums">{formatarReais(preparo.resumo.total)}</b>.
              </p>
              <ul className="flex flex-col gap-1">
                {preparo.resumo.porApp.map((p) => (
                  <li key={p.app} className="flex justify-between gap-4 tabular-nums">
                    <span>App {preparo.nomeDoApp[p.app] ?? p.app}</span>
                    <span>
                      {p.titulos} · {formatarReais(p.total)}
                    </span>
                  </li>
                ))}
              </ul>
              <TextoDoPerfil perfil={preparo.perfil} />
              {preparo.resumo.aCriar.length > 0 && (
                <p>
                  {preparo.resumo.aCriar.length === 1 ? "1 cadastro será criado" : `${preparo.resumo.aCriar.length} cadastros serão criados`} no Omie.
                </p>
              )}
              <p className="text-muted-foreground">
                O envio segue em segundo plano: pode fechar esta tela. Cada título fica na auditoria com o seu usuário.
              </p>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="ghost">
                    Cancelar
                  </Button>
                </DialogClose>
                <BotaoDeEnvio>Enviar {preparo.resumo.titulos}</BotaoDeEnvio>
              </DialogFooter>
            </FormularioDeAcao>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
