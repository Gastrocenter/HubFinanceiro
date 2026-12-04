import Link from "next/link";
import { FileSpreadsheet, Search } from "lucide-react";
import { Pilulas } from "@/components/pilulas";
import { buttonVariants } from "@/components/ui/button";

export type AbaDeCadastro = "profissional" | "convenio" | "unidade" | "fornecedores" | "categorias" | "omie";

/** Cada aba é uma rota (o link e o voltar do navegador funcionam). Profissionais, convênios e unidades são o de-para. */
const ABAS: { aba: AbaDeCadastro; rotulo: string; href: string }[] = [
  { aba: "profissional", rotulo: "Profissionais", href: "/cadastros?tipo=profissional" },
  { aba: "convenio", rotulo: "Convênios", href: "/cadastros?tipo=convenio" },
  { aba: "unidade", rotulo: "Unidades", href: "/cadastros?tipo=unidade" },
  { aba: "fornecedores", rotulo: "Fornecedores", href: "/cadastros/fornecedores" },
  { aba: "categorias", rotulo: "Categorias", href: "/cadastros/categorias" },
  { aba: "omie", rotulo: "Omie", href: "/cadastros/omie" },
];

/**
 * O topo das telas de Cadastros no layout do finora (issue 39): as abas em pílula, a busca da aba (no endereço) e o
 * Preparar Omie no canto, só para quem pode. `manter` são os outros parâmetros da aba, que a busca não pode perder.
 */
export function AbasDeCadastros({
  atual,
  busca,
  acaoDaBusca,
  manter = {},
  prepararOmie,
  semBusca = false,
}: {
  atual: AbaDeCadastro;
  busca: string;
  acaoDaBusca: string;
  manter?: Record<string, string>;
  prepararOmie: boolean;
  /** Aba sem lista para buscar (Omie). */
  semBusca?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pilulas rotulo="Cadastros" opcoes={ABAS.map((a) => ({ href: a.href, rotulo: a.rotulo, ativa: a.aba === atual }))} />
        {prepararOmie && (
          <Link href="/cadastros/preparar-omie" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileSpreadsheet aria-hidden />
            Preparar Omie
          </Link>
        )}
      </div>
      {!semBusca && (
        <form action={acaoDaBusca} role="search" className="flex max-w-md items-center gap-2">
          {Object.entries(manter).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label className="relative flex-1">
            <span className="sr-only">Buscar nesta aba</span>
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
      )}
    </div>
  );
}
