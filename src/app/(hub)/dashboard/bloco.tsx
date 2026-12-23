import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";

/** A superfície de todo bloco da Dashboard: branca, borda fina, sem sombra pesada (superfície neutra, 23/12/2026). */
export function Superficie({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("min-w-0 rounded-2xl border bg-card p-4 sm:p-5", className)}>{children}</div>;
}

/** O link para a tela dona de um bloco: texto curto e seta, sempre no mesmo lugar. */
export function LinkDaTela({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded text-sm font-medium text-foreground/80 underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40",
        className,
      )}
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/** Uma seção numerada da tela: título, uma frase do que ela mostra e o link para a tela dona. */
export function Secao({
  id,
  titulo,
  descricao,
  link,
  className,
  children,
}: {
  id: string;
  titulo: string;
  descricao?: React.ReactNode;
  link?: { href: string; rotulo: string };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold tracking-tight sm:text-lg">
            {titulo}
          </h2>
          {descricao && <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {link && <LinkDaTela href={link.href}>{link.rotulo}</LinkDaTela>}
      </div>
      {children}
    </section>
  );
}

/** O selo do regime do número: competência (pelo mês do procedimento) ou caixa (pelo dia do pagamento). */
export function Regime({ tipo }: { tipo: "competência" | "caixa" }) {
  return (
    <span className="rounded-full border px-2 py-px text-[11px] font-medium text-muted-foreground" title={tipo === "caixa" ? "Pelo dia do pagamento ou recebimento" : "Pelo mês do procedimento"}>
      {tipo}
    </span>
  );
}
