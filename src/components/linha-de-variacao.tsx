import { ArrowDownRight, ArrowUpRight, Equal, Minus } from "lucide-react";
import { cn } from "cn";
import type { Variacao } from "@/dominio/variacao";

/**
 * Onde a linha aparece: no tile pastel (cores fixas, que passam de 3:1 nos oito fundos), num cartão do tema ou no bloco
 * escuro do painel (tinta quase preta nos dois temas).
 */
type Superficie = "tile" | "cartao" | "escuro";

/**
 * Se subir é bom ("positiva": resultado, receita) ou ruim ("negativa": vencido). A cor do ícone segue o que a variação
 * significa; o sinal, a seta e o texto dizem o sentido.
 */
type Polaridade = "positiva" | "negativa";

const COR = {
  melhora: { tile: "text-tile-alta", cartao: "text-success", escuro: "text-tile-olive" },
  piora: { tile: "text-tile-queda", cartao: "text-destructive", escuro: "text-tile-pink" },
} as const;

const SENTIDO = {
  alta: { icone: ArrowUpRight, palavra: "alta" },
  queda: { icone: ArrowDownRight, palavra: "queda" },
  igual: { icone: Equal, palavra: "sem mudança" },
} as const;

const FUNDO: Record<Superficie, string> = { tile: "bg-tile-foreground/8", cartao: "bg-muted", escuro: "bg-white/10" };

function corDoIcone(sentido: Variacao["sentido"], polaridade: Polaridade, superficie: Superficie) {
  if (sentido !== "alta" && sentido !== "queda") return "";
  const melhora = (sentido === "alta") === (polaridade === "positiva");
  return COR[melhora ? "melhora" : "piora"][superficie];
}

/**
 * "+8% vs out/2026" (issues 15 e 16), numa linha só; a diferença em reais fica no título e no leitor de tela. O sinal, o ícone e a palavra para o leitor de tela dizem o sentido;
 * a cor do ícone só reforça. Sem dado no mês comparado, "—". `aviso` marca a conta que ainda pode mudar: "parcial" no
 * mês em andamento, "projeção" num mês futuro.
 */
export function LinhaDeVariacao({
  v,
  contra,
  aviso,
  polaridade = "positiva",
  superficie = "tile",
  className,
}: {
  v: Variacao;
  contra: string;
  aviso?: string;
  polaridade?: Polaridade;
  superficie?: Superficie;
  className?: string;
}) {
  const sentido = v.sentido ? SENTIDO[v.sentido] : null;
  const Icone = sentido?.icone ?? Minus;
  return (
    <span
      title={sentido ? `${v.percentual} (${v.diferenca}) vs ${contra}` : `Sem dado em ${contra}`}
      className={cn(
        "flex w-fit max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
        FUNDO[superficie],
        className,
      )}
    >
      <Icone className={cn("size-3.5 shrink-0", corDoIcone(v.sentido, polaridade, superficie))} aria-hidden />
      {sentido && <span className="sr-only">{`${sentido.palavra} de ${v.diferenca}:`}</span>}
      <span className="whitespace-nowrap">{sentido ? v.percentual : "—"} vs {contra}</span>
      {aviso && sentido && <span className="font-normal opacity-80">· {aviso}</span>}
    </span>
  );
}

/** O aviso da variação de um número do mês `mes`: parcial no corrente, projeção no futuro. */
export function avisoDoMes(mes: string, corrente: string): string | undefined {
  return mes === corrente ? "parcial" : mes > corrente ? "projeção" : undefined;
}
