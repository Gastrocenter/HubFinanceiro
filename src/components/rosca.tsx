import Link from "next/link";
import { centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";

export type FatiaDaRosca = { rotulo: string; valor: ValorExato; cor: string; href?: string };

// Raio com circunferência 100: o traço de cada fatia é o próprio percentual.
const RAIO = 15.9155;

/**
 * Rosca do mês, como a do finora: as fatias em volta e o total no centro. A geometria usa `centavosParaDesenho`; os
 * números escritos vêm exatos da legenda, que é também a leitura para leitor de tela.
 */
export function Rosca({ fatias, centro, legenda, titulo }: { fatias: FatiaDaRosca[]; centro: string; legenda: string; titulo: string }) {
  const desenho = fatias.map((f) => Math.max(0, centavosParaDesenho(f.valor)));
  const total = desenho.reduce((s, v) => s + v, 0);
  let inicio = 0;
  return (
    <section aria-label={titulo} className="rounded-[20px] bg-card p-4 sm:p-5">
      <div className="flex items-center gap-5">
        <div className="relative size-32 shrink-0">
          <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r={RAIO} fill="none" stroke="var(--muted)" strokeWidth="4.5" />
            {total > 0 &&
              fatias.map((f, i) => {
                const pct = (desenho[i] / total) * 100;
                const el = (
                  <circle
                    key={f.rotulo}
                    cx="18"
                    cy="18"
                    r={RAIO}
                    fill="none"
                    stroke={f.cor}
                    strokeWidth="4.5"
                    strokeDasharray={`${pct} ${100 - pct}`}
                    strokeDashoffset={-inicio}
                  />
                );
                inicio += pct;
                return el;
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-heading text-[0.8rem] font-semibold tabular-nums">{centro}</span>
            <span className="text-[0.7rem] text-muted-foreground">{legenda}</span>
          </div>
        </div>
        <ul className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
          {fatias.map((f) => {
            const conteudo = (
              <>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: f.cor }} aria-hidden />
                <span className="flex-1 truncate">{f.rotulo}</span>
                <span className="font-medium tabular-nums">{formatarReais(f.valor)}</span>
              </>
            );
            return (
              <li key={f.rotulo}>
                {f.href ? (
                  <Link href={f.href} className="flex items-center gap-2 rounded-md hover:underline">
                    {conteudo}
                  </Link>
                ) : (
                  <span className="flex items-center gap-2">{conteudo}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
