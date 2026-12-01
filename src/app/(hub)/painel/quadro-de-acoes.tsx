import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { cn } from "cn";
import { CORTE_DO_CARTAO_PROPRIO, COLUNAS, distribuirAcoes, fimDaSemana, type Coluna } from "@/painel/acoes";
import { formatarReais } from "@/dominio/formatar-reais";
import { mesDe, type Aba } from "@/dominio/selecao";
import { Skeleton } from "@/components/ui/skeleton";
import { contarPendenciasPorTipo, lerContasEmAberto, lerRepasseDoMes, lerSaudeDasSincronizacoes } from "./dados";

const TITULO_DA_COLUNA: Record<Coluna, string> = {
  vencido: "Vencido",
  hoje: "Vence hoje",
  semana: "Esta semana",
  em_dia: "Em dia",
};

const BORDA_DA_COLUNA: Record<Coluna, string> = {
  vencido: "border-t-destructive",
  hoje: "border-t-warning",
  semana: "border-t-info",
  em_dia: "border-t-success",
};

export function QuadroCarregando() {
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-4">
      {COLUNAS.map((c) => (
        <Skeleton key={c} className="h-48 rounded-xl" />
      ))}
    </div>
  );
}

/** O que cada perfil pode abrir: o cartão só aparece para quem abre a tela dele (issue 19). */
export type PodeVer = { contas: boolean; repasse: boolean; conferencia: boolean; categorias: boolean };

/**
 * "O que fazer hoje" (issue 19): Vencido → Vence hoje → Esta semana → Em dia, no fuso de São Paulo. Os cartões se movem
 * sozinhos pela data e pela situação; clicar abre a tela já filtrada. No celular, as colunas viram uma lista, na ordem.
 */
export async function QuadroDeAcoes({ aba, hoje, pode }: { aba: Aba; hoje: string; pode: PodeVer }) {
  const [contas, repasse, pendencias, sincronizacoes] = await Promise.all([
    pode.contas ? lerContasEmAberto(aba, hoje, fimDaSemana(hoje)) : undefined,
    pode.repasse ? lerRepasseDoMes(mesDe(hoje), aba) : undefined,
    pode.conferencia || pode.categorias ? contarPendenciasPorTipo() : undefined,
    pode.conferencia ? lerSaudeDasSincronizacoes() : undefined,
  ]);
  const quadro = distribuirAcoes({
    hoje,
    aba,
    corte: CORTE_DO_CARTAO_PROPRIO,
    contas,
    repasse,
    pendencias: pode.conferencia ? pendencias?.todas : undefined,
    semCategoria: pode.categorias ? pendencias?.semCategoria : undefined,
    sincronizacoesParadas: sincronizacoes?.paradas,
  });

  return (
    <div className="mt-4 grid gap-4 md:grid-cols-4">
      {COLUNAS.map((coluna) => (
        <section key={coluna} aria-labelledby={`coluna-${coluna}`} className={cn("rounded-xl border border-t-4 bg-card p-3", BORDA_DA_COLUNA[coluna])}>
          <h3 id={`coluna-${coluna}`} className="flex items-center justify-between text-sm font-semibold">
            {TITULO_DA_COLUNA[coluna]}
            <span className="text-xs font-normal text-muted-foreground">{quadro[coluna].length}</span>
          </h3>
          {quadro[coluna].length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">Nada aqui.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {quadro[coluna].map((c) => (
                <li key={c.chave}>
                  <Link
                    href={c.href}
                    className="block rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="flex items-start gap-1.5 font-medium">
                      {coluna === "em_dia" && <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
                      {c.titulo}
                    </span>
                    {c.texto && <span className="mt-1 block font-semibold tabular-nums">{c.texto}</span>}
                    {c.detalhe && <span className="mt-0.5 block text-xs text-muted-foreground">{c.detalhe}</span>}
                    {c.acimaDoCorte > 0 && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        + {c.acimaDoCorte} {c.acimaDoCorte === 1 ? "conta" : "contas"} acima de {formatarReais(CORTE_DO_CARTAO_PROPRIO)} em
                        cartão próprio (a tela mostra todas)
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
