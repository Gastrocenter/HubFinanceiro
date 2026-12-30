"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { contemBusca } from "@/cadastros/busca";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Campo de formulário para escolher um entre muitos, com busca. O valor vai no formulário por `name`. Com poucas opções,
 * use `Select`.
 */
export function CampoDeEscolha({ id, name, valor, aoEscolher, opcoes, vazio, placeholder }: {
  id: string;
  name: string;
  valor: string;
  aoEscolher: (valor: string) => void;
  opcoes: { valor: string; rotulo: string; detalhe?: string | null }[];
  /** O texto do campo sem nada escolhido. */
  vazio: string;
  placeholder: string;
}) {
  const [aberto, setAberto] = useState(false);
  const escolhida = opcoes.find((o) => o.valor === valor);
  return (
    // `modal`: dentro de um Dialog, é o que deixa a lista rolar com a roda do mouse.
    <Popover modal open={aberto} onOpenChange={setAberto}>
      <input type="hidden" name={name} value={valor} />
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="w-full min-w-0 justify-between rounded-xl px-3 font-normal">
          <span className={cn("truncate", !escolhida && "text-muted-foreground")}>{escolhida?.rotulo ?? vazio}</span>
          <ChevronDown data-icon="inline-end" className="text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command
          label={placeholder}
          defaultValue={valor || undefined}
          filter={(_valor, busca, palavras) => (contemBusca((palavras ?? []).join(" "), busca) ? 1 : 0)}
        >
          <CommandInput placeholder={placeholder} />
          <CommandList>
            <CommandEmpty>Nada com esse texto.</CommandEmpty>
            <CommandGroup>
              {opcoes.map((o) => (
                <CommandItem
                  key={o.valor}
                  value={o.valor}
                  keywords={[o.rotulo, o.detalhe ?? ""]}
                  data-checked={o.valor === valor}
                  onSelect={() => {
                    aoEscolher(o.valor);
                    setAberto(false);
                  }}
                >
                  <span className="min-w-0">
                    {o.rotulo}
                    {o.detalhe && <span className="block text-xs text-muted-foreground">{o.detalhe}</span>}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
