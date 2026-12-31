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
  ativa = false,
  scroll,
  className,
  valorClassName,
  children,
}: {
  titulo: string;
  Icone: LucideIcon;
  /** Já formatado ("R$ 1.234,56", "412"). */
  valor: string;
  fundo: FundoDoBloco;
  variacao?: React.ReactNode;
  href?: string;
  /** Mostra o anel de filtro ligado quando o cartão representa o filtro atual. */
  ativa?: boolean;
  /** Ao navegar por link, mantém a posição da tela (filtros da tabela). */
  scroll?: boolean;
  className?: string;
  valorClassName?: string;
  children?: React.ReactNode;
}) {
  const escuro = fundo === "escuro";
  const corpo = (
    <>
      <h3 className="flex items-center gap-2 text-base font-medium">
        <Icone className="size-4.5 shrink-0" aria-hidden />
        {titulo}
      </h3>
      <p className={cn("font-heading text-2xl font-semibold tracking-tight tabular-nums sm:text-[1.75rem]", valorClassName)}>{valor}</p>
      {variacao}
      {children && (
        <div className={cn("text-sm tabular-nums", escuro ? "text-sidebar-foreground/70" : "text-muted-foreground")}>{children}</div>
      )}
    </>
  );
  const classe = cn(
    "flex h-full min-w-0 flex-col gap-2 rounded-[20px] p-4 sm:p-5",
    FUNDO[fundo],
    ativa && "ring-2 ring-foreground/25 ring-offset-2 ring-offset-background",
    className,
  );
  return href ? (
    <Link
      href={href}
      scroll={scroll}
      aria-current={ativa ? "true" : undefined}
      className={cn(
        classe,
        "transition-[opacity,box-shadow,transform] hover:-translate-y-0.5 hover:opacity-90 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring",
      )}
    >
      {corpo}
    </Link>
  ) : (
    <section className={classe} aria-current={ativa ? "true" : undefined}>
      {corpo}
    </section>
  );
}
