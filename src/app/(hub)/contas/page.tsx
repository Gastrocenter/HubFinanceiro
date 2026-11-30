import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ehMes } from "@/dominio/selecao";

type Props = { searchParams: Promise<{ mes?: string }> };

/**
 * A página antiga virou duas (issue 11, D-1). Links antigos (`/contas?mes=AAAA-MM`, como o da pendência
 * `conta_sumiu`) caem em "a pagar", em todas as unidades, naquele mês por vencimento.
 */
async function Redirecionar({ searchParams }: Props): Promise<never> {
  const { mes } = await searchParams;
  if (ehMes(mes)) redirect(`/contas/pagar?mes=${mes}&aba=todas`);
  redirect("/contas/pagar");
}

// O endereço só é lido na requisição: fora do Suspense o pré-carregamento do build quebra (cache components).
export default function Contas(props: Props) {
  return (
    <Suspense fallback={null}>
      <Redirecionar {...props} />
    </Suspense>
  );
}
