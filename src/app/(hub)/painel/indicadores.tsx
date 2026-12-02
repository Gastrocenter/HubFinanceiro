import Link from "next/link";
import { ArrowUpRight, CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "cn";
import { formatarCentavos } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { comparacaoDoMes, hojeEmSaoPaulo, type Busca } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Skeleton } from "@/components/ui/skeleton";
import {
  contarPendenciasAbertas,
  lerRepasseDoMes,
  lerRepasseMaisRecente,
  lerSaudeDasSincronizacoes,
  mesCorrente,
} from "./dados";

const FUNDOS = {
  amarelo: "bg-tile-yellow",
  rosa: "bg-tile-pink",
  oliva: "bg-tile-olive",
  azul: "bg-tile-blue",
} as const;

/**
 * A variação de um tile: o número do mês `mes` contra o mês de comparação (issue 12). `lerComparado` devolve os
 * centavos do mês comparado, ou `null` quando ele não tem dado.
 */
async function Comparacao({
  busca,
  mes,
  centavos,
  lerComparado,
}: {
  busca: Promise<Busca>;
  mes: string;
  centavos: bigint | string;
  lerComparado: (mes: string) => Promise<bigint | string | null>;
}) {
  const contra = comparacaoDoMes(await busca, mes, hojeEmSaoPaulo());
  const v = variacao(centavos, await lerComparado(contra));
  return <LinhaDeVariacao v={v} contra={rotuloDoMes(contra)} aviso={avisoDoMes(mes, mesCorrente())} className="mt-2" />;
}

const repasseEmCentavos = async (mes: string) => {
  const r = await lerRepasseDoMes(mes);
  return r.titulos === 0 ? null : r.centavos;
};

/** Tile pastel do design: rótulo, número grande, a variação (quando há) e uma linha de contexto. O tile inteiro leva à tela. */
function Indicador({
  href,
  fundo,
  rotulo,
  valor,
  detalhe,
  comparacao,
}: {
  href: string;
  fundo: keyof typeof FUNDOS;
  rotulo: string;
  valor: string;
  detalhe: React.ReactNode;
  comparacao?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-h-36 flex-col rounded-3xl p-5 text-tile-foreground transition-[filter] hover:brightness-95",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        FUNDOS[fundo],
      )}
    >
      <span className="flex items-center justify-between text-sm font-medium">
        {rotulo}
        <ArrowUpRight className="size-4 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
      </span>
      <span className="mt-auto pt-4 font-heading text-3xl font-semibold tracking-tight tabular-nums">{valor}</span>
      {comparacao}
      <span className="mt-1 text-sm text-tile-foreground/85">{detalhe}</span>
    </Link>
  );
}

export function IndicadorCarregando() {
  return <Skeleton className="min-h-36 rounded-3xl" />;
}

export async function IndicadorDeRepasse({ busca }: { busca: Promise<Busca> }) {
  const repasse = await lerRepasseMaisRecente();
  if (!repasse) {
    return <Indicador href="/repasses" fundo="rosa" rotulo="Repasse a pagar" valor="—" detalhe="Nenhum lote de repasse sincronizado" />;
  }
  return (
    <Indicador
      href={`/repasses?mes=${repasse.mes}`}
      fundo="rosa"
      rotulo={`Repasse a pagar · ${rotuloDoMes(repasse.mes)}`}
      valor={formatarCentavos(repasse.centavos)}
      comparacao={<Comparacao busca={busca} mes={repasse.mes} centavos={repasse.centavos} lerComparado={repasseEmCentavos} />}
      detalhe={`${repasse.titulos} ${repasse.titulos === 1 ? "título" : "títulos"} de profissionais`}
    />
  );
}

export async function IndicadorDePendencias() {
  const abertas = await contarPendenciasAbertas();
  return (
    <Indicador
      href="/conferencia"
      fundo="azul"
      rotulo="Pendências abertas"
      valor={String(abertas)}
      detalhe={abertas === 0 ? "Tudo conferido com o ProDoctor" : "Divergências com o ProDoctor a revisar"}
    />
  );
}

export async function IndicadorDeSincronizacoes() {
  const { total, paradas } = await lerSaudeDasSincronizacoes();
  const emDia = total - paradas.length;
  return (
    <Indicador
      href="/conferencia"
      fundo="oliva"
      rotulo="Sincronizações em dia"
      valor={`${emDia} de ${total}`}
      detalhe={
        <span className="flex items-center gap-1.5">
          {paradas.length === 0 ? (
            <>
              <CircleCheck className="size-4 shrink-0" aria-hidden />
              Todas rodaram nas últimas 24 h
            </>
          ) : (
            <>
              <CircleAlert className="size-4 shrink-0" aria-hidden />
              <span className="truncate" title={paradas.join(", ")}>
                Parada: {paradas.join(", ")}
              </span>
            </>
          )}
        </span>
      }
    />
  );
}
