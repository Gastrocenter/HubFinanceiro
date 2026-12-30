import { centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";

export type FatiaDaRosca = { rotulo: string; valor: ValorExato; cor: string };

// Raio com circunferência 100: o traço de cada fatia é o próprio percentual.
const RAIO = 15.9155;
const TRACO = 4.6;
// Pontos percentuais de respiro entre fatias, para as pontas arredondadas não se encostarem.
const ESPACO = 4;

/**
 * Rosca do mês, como a do finora: as fatias em volta e o total no centro. A geometria usa `centavosParaDesenho`; os
 * números escritos vêm exatos do centro e da leitura para leitor de tela. O valor exato aparece no título (hover) e
 * na descrição da seção.
 */
export function Rosca({
  fatias,
  centro,
  centroCompleto,
  legenda,
  titulo,
}: {
  fatias: FatiaDaRosca[];
  centro: string;
  /** O valor exato por trás do `centro` abreviado ("R$ 236,5 mil" → "R$ 236.517,52"). */
  centroCompleto?: string;
  legenda: string;
  titulo: string;
}) {
  const desenho = fatias.map((f) => Math.max(0, centavosParaDesenho(f.valor)));
  const total = desenho.reduce((s, v) => s + v, 0);
  const positivas = desenho.filter((v) => v > 0).length;
  let inicio = 0;
  const leitura = `${titulo}. ${centroCompleto ?? centro}. ${fatias
    .map((f) => `${f.rotulo}: ${formatarReais(f.valor)}`)
    .join("; ")}.`;
  return (
    <section aria-label={leitura} className="flex h-full items-center justify-center p-2">
      <div className="relative size-44 sm:size-48" title={centroCompleto ?? centro}>
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={RAIO} fill="none" stroke="var(--muted)" strokeWidth={TRACO} />
          {total > 0 &&
            fatias.map((f, i) => {
              if (desenho[i] <= 0) return null;
              const pct = (desenho[i] / total) * 100;
              const arco = positivas > 1 ? Math.max(0, pct - ESPACO) : pct;
              const deslocamento = inicio + (positivas > 1 ? ESPACO / 2 : 0);
              inicio += pct;
              if (arco <= 0) return null;
              return (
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
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center" aria-hidden>
          <span className="font-heading text-lg leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-xl">
            {centro}
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">{legenda}</span>
        </div>
      </div>
    </section>
  );
}
