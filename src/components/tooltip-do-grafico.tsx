import { cn } from "cn";

/**
 * A caixa do tooltip dos gráficos do painel (issues 15, 17 e 18): fundo invertido, que contrasta nos dois temas, e
 * números alinhados. O conteúdo vem formatado da soma exata (ADR-0004).
 */
export function TooltipDoGrafico({ titulo, children, className }: { titulo: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background tabular-nums shadow-md", className)}>
      <p className="font-medium">{titulo}</p>
      {children}
    </div>
  );
}
