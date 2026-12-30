"use client";

import { useState } from "react";
import type { ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { contemBusca } from "@/cadastros/busca";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type OpcaoDaLista = { valor: string; rotulo: string; detalhe?: string | null };

/** O cmdk não aceita item de valor vazio, e vazio é "nenhuma" para as ações. */
const NENHUMA = "_nenhuma";

/**
 * Janela de escolher um entre muitos (categoria, cadastro do Omie, grupo do DRE), com busca. Escolher só marca: quem grava
 * é o "Salvar", com a consequência escrita na descrição. Monte só enquanto estiver aberta, para abrir sempre no valor atual.
 */
export function EscolherNaLista({
  titulo,
  descricao,
  acao,
  campos,
  campo,
  atual,
  opcoes,
  nenhuma,
  placeholder,
  aoFechar,
}: {
  titulo: string;
  descricao: React.ReactNode;
  acao: (f: FormData) => Promise<ResultadoDeAcao>;
  /** O que vai junto no formulário sem a pessoa ver. */
  campos: Record<string, string>;
  /** O nome do campo que leva o valor escolhido. */
  campo: string;
  /** Vazio quando nada foi escolhido. */
  atual: string;
  opcoes: OpcaoDaLista[];
  /** O nome da opção que tira a escolha. */
  nenhuma: string;
  placeholder: string;
  aoFechar: () => void;
}) {
  const [escolhido, setEscolhido] = useState(atual);
  const todas = [...opcoes, { valor: "", rotulo: nenhuma } as OpcaoDaLista];
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={acao} aoConcluir={aoFechar} className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{descricao}</DialogDescription>
          </DialogHeader>
          {Object.entries(campos).map(([nome, valor]) => (
            <input key={nome} type="hidden" name={nome} value={valor} />
          ))}
          <input type="hidden" name={campo} value={escolhido} />
          <Command
            label={titulo}
            defaultValue={atual || undefined}
            filter={(_valor, busca, palavras) => (contemBusca((palavras ?? []).join(" "), busca) ? 1 : 0)}
            className="border"
          >
            <CommandInput placeholder={placeholder} />
            <CommandList>
              <CommandEmpty>Nada com esse texto.</CommandEmpty>
              <CommandGroup>
                {todas.map((o) => (
                  <CommandItem
                    key={o.valor}
                    value={o.valor || NENHUMA}
                    keywords={[o.rotulo, o.detalhe ?? ""]}
                    data-checked={o.valor === escolhido}
                    onSelect={() => setEscolhido(o.valor)}
                  >
                    <span className="min-w-0">
                      <span className={o.valor ? undefined : "text-muted-foreground"}>{o.rotulo}</span>
                      {o.detalhe && <span className="block text-xs text-muted-foreground">{o.detalhe}</span>}
                      {o.valor === escolhido && <span className="sr-only"> (escolhida)</span>}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={escolhido === atual}>Salvar</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}
