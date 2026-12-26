import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";

/**
 * O conteúdo de um bloco. A superfície (painel creme, sem borda) é a da `Secao`, como a `.box` do finora (26/12/2026);
 * aqui fica só o arranjo de dentro.
 */
export function Superficie({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("min-w-0", className)}>{children}</div>;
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

/**
 * Um bloco da tela no padrão do finora: painel creme sem borda, cantos de 20px, e o título, a frase do que ele mostra e o
 * link para a tela dona dentro do painel. `painel={false}` deixa só o cabeçalho, para o bloco cujos itens já são painéis.
 */
export function Secao({
  id,
  titulo,
  descricao,
  link,
  painel = true,
  className,
  children,
}: {
  id: string;
  titulo: string;
  descricao?: React.ReactNode;
  link?: { href: string; rotulo: string };
  painel?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-4", painel && "rounded-[1.25rem] bg-card p-4 sm:p-[1.125rem]", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={id} className="font-heading text-xl leading-tight font-medium tracking-tight">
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
