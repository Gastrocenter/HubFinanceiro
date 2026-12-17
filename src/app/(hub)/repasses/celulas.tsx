import Link from "next/link";
import { cn } from "cn";
import { TableCell } from "@/components/ui/table";
import { Status } from "@/components/status";
import { formatarCentavos } from "@/dominio/formatar-reais";
import { rotuloDaUnidade, type SaldoDoProfissional } from "@/repasses/saldo";

/** As células da tabela de repasses e do extrato da clínica. */

export function Nome({ nome, id, ehMedico }: { nome: string; id: number | null; ehMedico: boolean | null }) {
  return (
    <>
      {nome}
      {id === null && <Status tom="erro" className="ml-2" title="Sem profissional no de-para">sem de-para</Status>}
      {ehMedico === false && <Status tom="neutro" className="ml-2">não é médico</Status>}
    </>
  );
}

/**
 * O débito de um profissional, por unidade: cada unidade é uma empresa (CNPJ e app do Omie próprios) e o débito de uma
 * não abate a outra. Sem débito, um traço, para os poucos que têm saltarem à vista.
 */
export function Debito({ saldo, campo }: { saldo: SaldoDoProfissional | null; campo: "anterior" | "paraOProximo" }) {
  const partes = (saldo?.porUnidade ?? []).filter((u) => u[campo] !== 0n);
  return (
    <TableCell className={cn("text-right tabular-nums", partes.length === 0 ? "text-muted-foreground" : "text-destructive")}>
      {partes.length === 0
        ? "—"
        : partes.map((u) => (
            <div key={u.unidade ?? "sem"} className="whitespace-nowrap">
              {formatarCentavos(u[campo])} <span className="text-xs text-muted-foreground">{rotuloDaUnidade(u.unidade)}</span>
            </div>
          ))}
    </TableCell>
  );
}

/** Uma célula de dinheiro: zero apagado e negativo em destaque, para o desconto e o débito saltarem à vista. */
export function Valor({ centavos, forte, href, rotulo }: { centavos: bigint; forte?: boolean; href?: string; rotulo?: string }) {
  return (
    <TableCell
      className={cn(
        "text-right tabular-nums",
        centavos < 0n && "text-destructive",
        centavos === 0n && "text-muted-foreground",
        forte && "font-semibold",
      )}
    >
      {href ? (
        <Link href={href} className="underline underline-offset-4" aria-label={`${rotulo}: ${formatarCentavos(centavos)}`}>
          {formatarCentavos(centavos)}
        </Link>
      ) : (
        formatarCentavos(centavos)
      )}
    </TableCell>
  );
}
