import Link from "next/link";
import { cn } from "cn";

/** Pílulas de escolha, como as do finora: cada uma é um link, e a ativa fica marcada para o leitor de tela. */
export function Pilulas({ rotulo, opcoes, className }: { rotulo: string; opcoes: { href: string; rotulo: string; ativa: boolean }[]; className?: string }) {
  return (
    <nav aria-label={rotulo} className={cn("flex flex-wrap gap-1.5", className)}>
      {opcoes.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.ativa ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-1.5 text-xs font-semibold",
            o.ativa ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
          )}
        >
          {o.rotulo}
        </Link>
      ))}
    </nav>
  );
}
