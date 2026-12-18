"use client";

import { useState } from "react";
import { formatarReais } from "@/dominio/formatar-reais";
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
import { cancelarTituloNoOmie } from "../../omie/acoes";

/**
 * Excluir (a pagar) ou cancelar (a receber) no Omie o título que mudou no ProDoctor (issue 26). Não tem volta, então
 * pede confirmação. O banco recusa se o título não está enviado ou se já tem baixa.
 */
export function CancelarNoOmie({ chave, natureza, pessoa, valor }: { chave: string; natureza: "pagar" | "receber"; pessoa: string; valor: string }) {
  const [aberto, setAberto] = useState(false);
  const verbo = natureza === "pagar" ? "Excluir" : "Cancelar";
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {verbo} no Omie
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={cancelarTituloNoOmie} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{verbo} o título no Omie?</DialogTitle>
            <DialogDescription>
              {pessoa}, {formatarReais(valor)}. O título {natureza === "pagar" ? "é excluído" : "é cancelado"} no Omie. Não dá
              para desfazer pelo Hub. Fica no log de auditoria com o seu usuário.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="chave" value={chave} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Voltar
              </Button>
            </DialogClose>
            <BotaoDeEnvio variant="destructive">{verbo} no Omie</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
