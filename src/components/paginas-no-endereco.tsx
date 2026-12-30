import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Anterior e próxima de uma lista que o servidor corta em páginas; a página fica no endereço. */
export function PaginasNoEndereco({ pagina, paginas, href }: { pagina: number; paginas: number; href: (pagina: number) => string }) {
  if (paginas <= 1) return null;
  const ir = (para: number, rotulo: string, icone: React.ReactNode) =>
    para < 1 || para > paginas ? (
      <Button variant="outline" size="icon" disabled aria-label={rotulo}>{icone}</Button>
    ) : (
      <Button asChild variant="outline" size="icon">
        <Link href={href(para)} aria-label={rotulo}>{icone}</Link>
      </Button>
    );
  return (
    <nav aria-label="Páginas" className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <span className="tabular-nums">Página {Math.min(pagina, paginas)} de {paginas}</span>
      {ir(pagina - 1, "Página anterior", <ChevronLeft />)}
      {ir(pagina + 1, "Próxima página", <ChevronRight />)}
    </nav>
  );
}
