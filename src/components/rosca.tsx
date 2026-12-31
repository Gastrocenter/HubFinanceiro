import Link from "next/link";
import { cn } from "cn";
import { centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";

export type FatiaDaRosca = {
  rotulo: string;
  valor: ValorExato;
  cor: string;
  href?: string;
  /** Fatia correspondente ao filtro ativo; as outras ficam apagadas. */
  ativa?: boolean;
};

// Raio com circunferência 100: o traço de cada fatia é o próprio percentual.
const RAIO = 15.9155;
const TRACO = 4.6;
// Pontos percentuais de respiro entre fatias, para as pontas arredondadas não se encostarem.
const ESPACO = 4;

/**
 * Rosca do mês, como a do finora: as fatias em volta e o total no centro. A geometria usa `centavosParaDesenho`; os
 * números escritos vêm exatos do centro e da leitura para leitor de tela. O valor exato aparece no título (hover) e
 * na descrição da seção. Quando a fatia tem `href`, ela é um link real que aplica o filtro correspondente.
 */
export function Rosca({
  fatias,
  centro,
  centroCompleto,
  legenda,
  titulo,
  className,
}: {
  fatias: FatiaDaRosca[];
  centro: string;
  /** O valor exato por trás do `centro` abreviado ("R$ 236,5 mil" → "R$ 236.517,52"). */
  centroCompleto?: string;
  legenda: string;
  titulo: string;
  className?: string;
}) {
  const desenho = fatias.map((f) => Math.max(0, centavosParaDesenho(f.valor)));
  const total = desenho.reduce((s, v) => s + v, 0);
  const positivas = desenho.filter((v) => v > 0).length;
  const algumaAtiva = fatias.some((f) => f.ativa);
  let inicio = 0;
  const leitura = `${titulo}. ${centroCompleto ?? centro}. ${fatias
    .map((f) => `${f.rotulo}: ${formatarReais(f.valor)}`)
    .join("; ")}.`;
  return (
    <section aria-label={leitura} className={cn("flex h-full min-w-0 items-center justify-center p-1", className)}>
      <div className="relative size-32 sm:size-36 xl:size-44" title={centroCompleto ?? centro}>
        <svg viewBox="0 0 36 36" className="size-full -rotate-90">
          <circle cx="18" cy="18" r={RAIO} fill="none" stroke="var(--muted)" strokeWidth={TRACO} />
          {total > 0 &&
            fatias.map((f, i) => {
              if (desenho[i] <= 0) return null;
              const pct = (desenho[i] / total) * 100;
              const arco = positivas > 1 ? Math.max(0, pct - ESPACO) : pct;
              const deslocamento = inicio + (positivas > 1 ? ESPACO / 2 : 0);
              inicio += pct;
              if (arco <= 0) return null;
              const circulo = (
                <circle
                  key={f.rotulo}
                  cx="18"
                  cy="18"
                  r={RAIO}
                  fill="none"
                  stroke={f.cor}
                  strokeWidth={TRACO}
                  strokeLinecap="round"
                  strokeDasharray={`${arco} ${100 - arco}`}
                  strokeDashoffset={-deslocamento}
                  opacity={algumaAtiva && !f.ativa ? 0.25 : 1}
                  className="transition-[opacity,stroke-width] duration-150"
                >
                  <title>{`${f.rotulo}: ${formatarReais(f.valor)}`}</title>
                </circle>
              );
              if (!f.href) return circulo;
              return (
                <Link
                  key={f.rotulo}
                  href={f.href}
                  scroll={false}
                  aria-label={`Filtrar a tabela por ${f.rotulo}`}
                  aria-current={f.ativa ? "true" : undefined}
                  className="cursor-pointer outline-none [&:focus-visible>circle]:[stroke-width:6] [&:hover>circle]:[stroke-width:5.4]"
                >
                  {circulo}
                </Link>
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center" aria-hidden>
          <span className="font-heading text-base leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-lg xl:text-xl">
            {centro}
          </span>
          <span className="mt-0.5 text-[0.65rem] text-muted-foreground xl:text-xs">{legenda}</span>
        </div>
      </div>
    </section>
  );
}
