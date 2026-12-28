"use client";

import { useState } from "react";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Label } from "@/components/ui/label";
import type { Natureza } from "@/contas/categorias";
import type { SugestaoDeCategoria } from "@/omie/de-para";
import { ligarCategoriasSugeridas } from "./acoes";

/** As ligações sugeridas pelo nome num app do Omie (issue 58). Nada é gravado sem a pessoa conferir a lista. */
export function SugestoesDoOmie({
  app,
  natureza,
  sugestoes,
}: {
  app: { codigo: string; nome: string };
  natureza: Natureza;
  sugestoes: SugestaoDeCategoria[];
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Conferir {sugestoes.length} {sugestoes.length === 1 ? "sugestão" : "sugestões"} de {app.nome}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <FormularioDeAcao acao={ligarCategoriasSugeridas} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Ligar categorias em {app.nome}</DialogTitle>
            <DialogDescription>
              Itens do ProDoctor e a categoria de mesmo nome no app do Omie. Desmarque o que não estiver certo.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="app" value={app.codigo} />
          <input type="hidden" name="natureza" value={natureza} />
          <ul className="flex max-h-80 flex-col gap-2.5 overflow-y-auto">
            {sugestoes.map((s) => (
              <li key={s.item} className="flex items-start gap-2">
                <Checkbox id={`sugestao-${app.codigo}-${s.codigo}`} name="ligacao" value={`${s.codigo}|${s.item}`} defaultChecked className="mt-0.5" />
                <Label htmlFor={`sugestao-${app.codigo}-${s.codigo}`} className="flex flex-col items-start gap-0.5 font-normal">
                  <span>{s.item}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono">{s.codigo}</span> {s.descricao}
                  </span>
                </Label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Fica no log de auditoria com o seu usuário.</p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio>Ligar as marcadas</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
