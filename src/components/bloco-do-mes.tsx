import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

const FUNDO = {
  escuro: "bg-sidebar text-sidebar-foreground",
  rosa: "em-tile bg-tile-pink",
  azul: "em-tile bg-tile-blue",
  amarelo: "em-tile bg-tile-yellow",
  oliva: "em-tile bg-tile-olive",
} as const;

export type FundoDoBloco = keyof typeof FUNDO;

/**
 * Um bloco de número do mês, como os do finora: título com ícone, número grande, a variação e o contexto. Com `href`, o
 * bloco inteiro abre a tela que mostra exatamente aquele número.
 */
export function BlocoDoMes({
  titulo,
  Icone,
  valor,
  fundo,
  variacao,
  href,
  children,
}: {
  titulo: string;
  Icone: LucideIcon;
  /** Já formatado ("R$ 1.234,56", "412"). */
  valor: string;
  fundo: FundoDoBloco;
  variacao?: React.ReactNode;
  href?: string;
  children?: React.ReactNode;
}) {
  const escuro = fundo === "escuro";
  const corpo = (
    <>
      <h3 className="flex items-center gap-2 text-base font-medium">
        <Icone className="size-4.5" aria-hidden />
        {titulo}
      </h3>
      <p className="font-heading text-2xl font-semibold tracking-tight tabular-nums sm:text-[1.75rem]">{valor}</p>
      {variacao}
      {children && (
        <div className={cn("text-sm tabular-nums", escuro ? "text-sidebar-foreground/70" : "text-muted-foreground")}>{children}</div>
      )}
    </>
  );
  const classe = cn("flex flex-col gap-2 rounded-[20px] p-4 sm:p-5", FUNDO[fundo]);
  return href ? (
    <Link href={href} className={cn(classe, "transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring")}>
      {corpo}
    </Link>
  ) : (
    <section className={classe}>{corpo}</section>
  );
}
