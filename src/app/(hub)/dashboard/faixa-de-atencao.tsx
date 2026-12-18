import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import { somarDias } from "@/contas/periodo";
import { formatarReais } from "@/dominio/formatar-reais";
import { mesDe, type Aba } from "@/dominio/selecao";
import { CORTE_DO_CARTAO_PROPRIO, distribuirAcoes } from "@/painel/acoes";
import { atencaoDoDia } from "@/painel/dashboard";
import { Skeleton } from "@/components/ui/skeleton";
import { contarPendenciasPorTipo, lerContasEmAberto, lerRepasseDoMes, lerSaudeDasSincronizacoes } from "./dados";

/** Até quantos dias à frente a faixa olha os vencimentos ("vence esta semana" cabe aqui). */
const HORIZONTE_EM_DIAS = 30;

/** O que cada perfil pode abrir: o item só aparece para quem abre a tela dele (issue 19). */
export type PodeVer = { contas: boolean; repasse: boolean; conferencia: boolean; categorias: boolean };

export function FaixaCarregando() {
  return <Skeleton className="h-11 rounded-2xl" />;
}

/**
 * "Precisa de atenção" do Dashboard (issue 54): uma linha, não um quadro. Cada item é uma contagem com o link da tela
 * dona, já filtrada, com as mesmas regras do quadro de ações (issue 19). O detalhe fica na tela dona.
 */
export async function FaixaDeAtencao({ aba, hoje, pode }: { aba: Aba; hoje: string; pode: PodeVer }) {
  const [contas, repasse, pendencias, sincronizacoes] = await Promise.all([
    pode.contas ? lerContasEmAberto(aba, hoje, somarDias(hoje, HORIZONTE_EM_DIAS)) : undefined,
    pode.repasse ? lerRepasseDoMes(mesDe(hoje), aba) : undefined,
    pode.conferencia || pode.categorias ? contarPendenciasPorTipo() : undefined,
    pode.conferencia ? lerSaudeDasSincronizacoes() : undefined,
  ]);
  const itens = atencaoDoDia(
    distribuirAcoes({
      hoje,
      aba,
      corte: CORTE_DO_CARTAO_PROPRIO,
      contas,
      repasse,
      pendencias: pode.conferencia ? pendencias?.todas : undefined,
      semCategoria: pode.categorias ? pendencias?.semCategoria : undefined,
      sincronizacoesParadas: sincronizacoes?.paradas,
    }),
  );

  if (itens.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-card px-4 py-2.5 text-sm text-muted-foreground">
        <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
        Nada precisa de atenção hoje.
      </p>
    );
  }

  return (
    <section aria-labelledby="precisa-de-atencao" className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-2xl bg-tile-yellow px-4 py-2.5 text-sm text-tile-foreground">
      <h2 id="precisa-de-atencao" className="flex items-center gap-1.5 font-semibold">
        <CircleAlert className="size-4 shrink-0 self-center" aria-hidden />
        Precisa de atenção:
      </h2>
      <ul className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {itens.map((i, n) => (
          <li key={i.chave} className="flex items-baseline gap-x-2">
            {n > 0 && <span aria-hidden>·</span>}
            <Link
              href={i.href}
              title={
                i.acimaDoCorte > 0
                  ? `+ ${i.acimaDoCorte} acima de ${formatarReais(CORTE_DO_CARTAO_PROPRIO)} em item próprio`
                  : i.detalhe || undefined
              }
              className="underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-ring"
            >
              {i.titulo}
              {i.texto && <span className="tabular-nums"> ({i.texto})</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
