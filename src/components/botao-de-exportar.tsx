import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Baixa a lista à vista como planilha, com os mesmos filtros. */
export function BotaoDeExportar({ href }: { href: string }) {
  return (
    <Button asChild variant="outline">
      <a href={href} download>
        <Download data-icon="inline-start" aria-hidden />
        Exportar
      </a>
    </Button>
  );
}
