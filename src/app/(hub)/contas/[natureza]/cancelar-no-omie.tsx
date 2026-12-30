"use client";

import { formatarReais } from "@/dominio/formatar-reais";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cancelarTituloNoOmie } from "../../omie/acoes";

/**
 * Excluir (a pagar) ou cancelar (a receber) no Omie o título que mudou no ProDoctor (issue 26). Não tem volta, então
 * pede confirmação. O banco recusa se o título não está enviado ou se já tem baixa. Abre pelo menu "⋯" da linha.
 */
export function CancelarNoOmie({ chave, natureza, pessoa, valor, aberto, setAberto }: {
  chave: string;
  natureza: "pagar" | "receber";
  pessoa: string;
  valor: string;
  aberto: boolean;
  setAberto: (aberto: boolean) => void;
}) {
  const verbo = natureza === "pagar" ? "Excluir" : "Cancelar";
  return (
    <AlertDialog open={aberto} onOpenChange={setAberto}>
      <AlertDialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={cancelarTituloNoOmie} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{verbo} o título no Omie?</AlertDialogTitle>
            <AlertDialogDescription>
              {pessoa}, {formatarReais(valor)}. O título {natureza === "pagar" ? "é excluído" : "é cancelado"} no Omie. Não dá
              para desfazer pelo Hub. Fica no log de auditoria com o seu usuário.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input type="hidden" name="chave" value={chave} />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Voltar</AlertDialogCancel>
            <BotaoDeEnvio variant="destructive">{verbo} no Omie</BotaoDeEnvio>
          </AlertDialogFooter>
        </FormularioDeAcao>
      </AlertDialogContent>
    </AlertDialog>
  );
}
