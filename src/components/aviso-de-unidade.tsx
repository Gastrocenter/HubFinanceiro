import Link from "next/link";
import type { Aba } from "@/dominio/selecao";

/**
 * Na receita e nos repasses, a unidade vem do convênio (issue 13). Numa aba de unidade, lembra que o convênio sem
 * unidade só entra em Todas, e leva a quem pode corrigir.
 */
export function AvisoDeUnidade({ aba }: { aba: Aba }) {
  if (aba === "todas") return null;
  return (
    <p className="mt-4 text-sm text-muted-foreground">
      Separado pela unidade do convênio. Convênio sem unidade aparece só na aba Todas;{" "}
      <Link href="/cadastros?tipo=convenio&filtro=sem-unidade" className="underline">
        ver convênios sem unidade
      </Link>
      .
    </p>
  );
}
