import { Skeleton } from "@/components/ui/skeleton";

/**
 * Fallback de Suspense com o formato das telas do Hub: título, filtros, indicadores e tabelas.
 * A pessoa vê o layout chegando em vez de um "Carregando…".
 */
export function EsqueletoDeTela({
  indicadores = 0,
  tabelas = 1,
  filtros = true,
  largura = "max-w-5xl",
  soConteudo = false,
}: {
  indicadores?: number;
  tabelas?: number;
  filtros?: boolean;
  largura?: string;
  /** Dentro de uma `Tela` com o cabeçalho já à vista: só indicadores e tabelas, sem repetir margem e título. */
  soConteudo?: boolean;
}) {
  return (
    <div className={soConteudo ? "w-full min-w-0 *:first:mt-0" : `mx-auto w-full min-w-0 ${largura} p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4`} aria-busy="true" aria-label="Carregando">
      {!soConteudo && (
        <>
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        </>
      )}
      {filtros && !soConteudo && (
        <div className="mt-6 flex gap-2">
          {[88, 96, 80, 92].map((w) => (
            <Skeleton key={w} className="h-8 rounded-lg" style={{ width: w }} />
          ))}
        </div>
      )}
      {indicadores > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: indicadores }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-[20px]" />
          ))}
        </div>
      )}
      {Array.from({ length: tabelas }, (_, t) => (
        <div key={t} className="mt-8">
          <Skeleton className="h-6 w-48" />
          <div className="mt-3 flex flex-col gap-2">
            {[0, 1, 2, 3, 4].map((l) => (
              <Skeleton key={l} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
