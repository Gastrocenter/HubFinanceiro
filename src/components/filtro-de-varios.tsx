"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { contemBusca } from "@/cadastros/busca";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Filtro por um ou vários valores entre muitos (`docs/padrao-de-telas.md`), com busca. Marcar muda o endereço na hora e a
 * lista continua aberta; o botão diz o que está escolhido. Um valor só, entre poucos: `FiltroNoEndereco`.
 */
export function FiltroDeVarios({ rotulo, todos, varios, opcoes, marcados, hrefDe }: {
  /** O que se filtra, para o leitor de tela e o campo de busca: "Categoria". */
  rotulo: string;
  /** Sem nada marcado: "Todas as categorias". */
  todos: string;
  /** Com mais de um, depois do número: "categorias". */
  varios: string;
  opcoes: { valor: string; rotulo: string }[];
  marcados: string[];
  hrefDe: (proximos: string[]) => string;
}) {
  const router = useRouter();
  const [mudando, iniciar] = useTransition();
  // A marca aparece no clique; a lista de trás chega quando o servidor responde.
  const [escolhidos, marcar] = useOptimistic(marcados);
  const ir = (proximos: string[]) =>
    iniciar(() => {
      marcar(proximos);
      router.push(hrefDe(proximos), { scroll: false });
    });
  const texto =
    escolhidos.length === 0 ? todos : escolhidos.length === 1 ? (opcoes.find((o) => o.valor === escolhidos[0])?.rotulo ?? todos) : `${escolhidos.length} ${varios}`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-w-full font-normal" aria-label={`${rotulo}: ${texto}`} aria-busy={mudando || undefined}>
          <span className="truncate">{texto}</span>
          <ChevronDown data-icon="inline-end" className="text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command label={rotulo} filter={(_valor, busca, palavras) => (contemBusca((palavras ?? []).join(" "), busca) ? 1 : 0)}>
          <CommandInput placeholder={`Buscar ${rotulo.toLowerCase()}`} />
          <CommandList>
            <CommandEmpty>Nada com esse texto.</CommandEmpty>
            <CommandGroup>
              {opcoes.map((o) => {
                const marcado = escolhidos.includes(o.valor);
                return (
                  <CommandItem
                    key={o.valor}
                    value={o.valor}
                    keywords={[o.rotulo]}
                    data-checked={marcado}
                    onSelect={() => ir(marcado ? escolhidos.filter((v) => v !== o.valor) : [...escolhidos, o.valor])}
                  >
                    {o.rotulo}
                    {marcado && <span className="sr-only"> (marcada)</span>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
        {escolhidos.length > 0 && (
          <div className="border-t p-1">
            <Button variant="ghost" size="sm" className="w-full" onClick={() => ir([])}>
              Mostrar {todos.toLowerCase()}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
