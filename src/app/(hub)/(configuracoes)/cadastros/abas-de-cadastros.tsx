import Link from "next/link";
import { Search } from "lucide-react";
import { Pilulas } from "@/components/pilulas";
import { buttonVariants } from "@/components/ui/button";

export type AbaDeCadastro = "profissional" | "convenio" | "unidade";

/** O de-para, uma aba por tipo. Fornecedores, Categorias e Omie são telas próprias no menu de Configurações. */
const ABAS: { aba: AbaDeCadastro; rotulo: string }[] = [
  { aba: "profissional", rotulo: "Profissionais" },
  { aba: "convenio", rotulo: "Convênios" },
  { aba: "unidade", rotulo: "Unidades" },
];

export function AbasDeCadastros({ atual }: { atual: AbaDeCadastro }) {
  return <Pilulas rotulo="Cadastros" opcoes={ABAS.map((a) => ({ href: `/cadastros?tipo=${a.aba}`, rotulo: a.rotulo, ativa: a.aba === atual }))} />;
}

/** A busca pelo nome, no endereço. `manter` são os outros parâmetros da tela, que a busca não pode perder. */
export function BuscaDeCadastros({ busca, acaoDaBusca, manter = {} }: { busca: string; acaoDaBusca: string; manter?: Record<string, string> }) {
  return (
    <form action={acaoDaBusca} role="search" className="flex max-w-md items-center gap-2">
      {Object.entries(manter).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="relative flex-1">
        <span className="sr-only">Buscar nesta tela</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={busca}
          placeholder="Buscar pelo nome"
          className="h-9 w-full rounded-full border border-input bg-card pr-3 pl-9 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>
      <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
        Buscar
      </button>
      {busca && (
        <Link
          href={`${acaoDaBusca}${Object.keys(manter).length ? `?${new URLSearchParams(manter)}` : ""}`}
          className="text-sm text-muted-foreground underline"
        >
          Limpar
        </Link>
      )}
    </form>
  );
}
