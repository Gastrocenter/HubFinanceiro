"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { Bar, BarChart, Cell, XAxis, YAxis } from "recharts";
import { cn } from "cn";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { TooltipDoGrafico } from "@/components/tooltip-do-grafico";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { ROTULO_SEM_UNIDADE } from "@/receita/totais-da-receita";

/** Uma barra: os números só desenham; os textos (do valor exato, formatado no servidor) são o que se lê (ADR-0004). */
export type BarraDeReceita = {
  mes: string;
  rotulo: string;
  /** Centavos inteiros, zero se negativo: só a altura, nunca conta nem texto. Numa aba de unidade, só `total`. */
  alturaTotal: number;
  alturaStella: number;
  alturaSabin: number;
  alturaSemUnidade: number;
  texto: { total: string; stella: string; sabin: string; semUnidade: string };
  emAndamento: boolean;
  escolhido: boolean;
  /** A Receita no mesmo mês e na mesma aba. */
  href: string;
};

const config = {
  total: { label: "Receita de produção", color: "var(--chart-1)" },
  stella: { label: ROTULO_DA_ABA.stella, color: "var(--chart-5)" },
  sabin: { label: ROTULO_DA_ABA.sabin, color: "var(--chart-3)" },
  semUnidade: { label: ROTULO_SEM_UNIDADE, color: "var(--chart-1)" },
} satisfies ChartConfig;

const UNIDADES = ["stella", "sabin", "semUnidade"] as const;
const ALTURA = { stella: "alturaStella", sabin: "alturaSabin", semUnidade: "alturaSemUnidade" } as const;

/** Valor positivo pequeno ainda aparece (2 px); zero não. */
const alturaMinima = (altura: number | null | undefined) => ((altura ?? 0) > 0 ? 2 : 0);

/**
 * Receita líquida por mês (issues 15 e 20). Na aba Todas, cada barra empilha Stella Central, Albert Sabin e Sem unidade;
 * numa unidade, é a barra dela. Passar o mouse mostra os valores; clicar abre a
 * Receita no mês e na aba. O teclado e o leitor de tela usam os links embaixo, um por mês, com o valor no rótulo. O mês
 * em andamento leva listras (ou fica mais claro, empilhado), para não parecer queda.
 */
export function BarrasDeReceita({ barras, porUnidade }: { barras: BarraDeReceita[]; porUnidade: boolean }) {
  const router = useRouter();
  const listras = `listras-${useId().replace(/:/g, "")}`;
  return (
    <div>
      <ChartContainer config={config} className="aspect-auto h-56 w-full cursor-pointer" aria-hidden>
        <BarChart
          data={barras}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="18%"
          onClick={(estado) => {
            const barra = barras[Number(estado?.activeTooltipIndex)];
            if (barra) router.push(barra.href);
          }}
        >
          <defs>
            <pattern id={listras} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="10" fill="var(--color-total)" />
            </pattern>
          </defs>
          <XAxis dataKey="rotulo" hide />
          <YAxis hide domain={[0, "dataMax"]} />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={({ active, payload }) => {
              const barra = active ? (payload?.[0]?.payload as BarraDeReceita | undefined) : undefined;
              if (!barra) return null;
              return (
                <TooltipDoGrafico titulo={`${barra.rotulo}${barra.emAndamento ? " · em andamento" : ""}`}>
                  {porUnidade && UNIDADES.map((u) => <p key={u}>{config[u].label} {barra.texto[u]}</p>)}
                  <p className={porUnidade ? "font-medium" : undefined}>
                    {porUnidade ? "Total " : ""}
                    {barra.texto.total}
                  </p>
                </TooltipDoGrafico>
              );
            }}
          />
          {porUnidade ? (
            UNIDADES.map((u, i) => (
              <Bar
                key={u}
                dataKey={ALTURA[u]}
                stackId="receita"
                fill={`var(--color-${u})`}
                radius={i === UNIDADES.length - 1 ? [4, 4, 0, 0] : undefined}
              >
                {barras.map((b) => (
                  <Cell key={b.mes} fillOpacity={b.emAndamento ? 0.45 : 1} />
                ))}
              </Bar>
            ))
          ) : (
            <Bar dataKey="alturaTotal" radius={[4, 4, 0, 0]} minPointSize={alturaMinima}>
              {barras.map((b) => (
                <Cell
                  key={b.mes}
                  fill={b.emAndamento ? `url(#${listras})` : "var(--color-total)"}
                  stroke={b.emAndamento ? "var(--color-total)" : undefined}
                />
              ))}
            </Bar>
          )}
        </BarChart>
      </ChartContainer>
      <ol className="mt-2 flex border-t border-border pt-2" aria-label="Receita de produção por mês: abrir a Receita do mês">
        {barras.map((b) => (
          <li key={b.mes} className="relative flex flex-1 justify-center">
            <Link
              href={b.href}
              aria-current={b.escolhido ? "true" : undefined}
              aria-label={`${b.rotulo}${b.emAndamento ? " (em andamento)" : ""}: ${b.texto.total}${
                porUnidade ? UNIDADES.map((u) => `, ${config[u].label} ${b.texto[u]}`).join("") : ""
              }`}
              className={cn(
                "group rounded-md px-2 py-1 text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                b.escolhido ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {b.rotulo}
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 rounded-lg bg-foreground px-2 py-1 whitespace-nowrap text-background tabular-nums shadow-md group-focus-visible:block"
              >
                {b.texto.total}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {porUnidade && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {UNIDADES.map((u) => (
            <span key={u} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: config[u].color }} aria-hidden />
              {config[u].label}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
