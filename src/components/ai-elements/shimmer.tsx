import { cn } from "cn";
import type { CSSProperties } from "react";

/**
 * Texto com brilho correndo, para "Pensando…" e "Lendo as contas…" (AI Elements, adaptado). Só CSS: o original criava
 * um componente do `motion` a cada render. Quem pede menos movimento vê o texto parado.
 */
export function Shimmer({
  children,
  className,
  duration = 2,
}: {
  children: string;
  className?: string;
  duration?: number;
}) {
  return (
    <span
      className={cn(
        "inline-block animate-[brilho-do-texto_var(--duracao)_linear_infinite] bg-[linear-gradient(90deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-size-[250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground",
        className,
      )}
      style={{ "--duracao": `${duration}s` } as CSSProperties}
      role="status"
    >
      {children}
    </span>
  );
}
