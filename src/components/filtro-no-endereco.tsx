"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Filtro por um valor (`docs/padrao-de-telas.md`): escolher muda o endereço, e o servidor lê só o que o filtro mostra. */
export function FiltroNoEndereco({ rotulo, atual, opcoes }: { rotulo: string; atual: string; opcoes: { valor: string; rotulo: string; href: string }[] }) {
  const router = useRouter();
  const [mudando, iniciar] = useTransition();
  return (
    <Select
      value={atual}
      onValueChange={(valor) => {
        const opcao = opcoes.find((o) => o.valor === valor);
        if (opcao) iniciar(() => router.push(opcao.href, { scroll: false }));
      }}
    >
      <SelectTrigger aria-label={rotulo} aria-busy={mudando || undefined} className="max-w-full">
        {/* O texto vem junto no HTML: sem ele, o Radix só o escreve depois de a página carregar. */}
        <SelectValue>{opcoes.find((o) => o.valor === atual)?.rotulo}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper">
        {opcoes.map((o) => (
          <SelectItem key={o.valor} value={o.valor}>
            {o.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
