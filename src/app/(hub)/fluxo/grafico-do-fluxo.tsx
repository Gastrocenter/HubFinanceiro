"use client";

import { Bar, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { TooltipDoGrafico } from "@/components/tooltip-do-grafico";

/** Um ponto: centavos só para desenhar (geometria); os textos vêm da soma exata no servidor (ADR-0004). */
export type PontoDoGrafico = {
  rotulo: string;
  entradasRealizadas: number;
  entradasProjetadas: number;
  saidasRealizadas: number;
  saidasProjetadas: number;
  acumulado: number;
  texto: { entradas: string; saidas: string; resultado: string; acumulado: string; projetado: boolean };
};

const config = {
  entradas: { label: "Entradas", color: "var(--chart-4)" },
  saidas: { label: "Saídas", color: "var(--chart-2)" },
  acumulado: { label: "Acumulado", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** O projetado aparece mais claro, na mesma cor do realizado. */
const OPACIDADE_DO_PROJETADO = 0.4;

/**
 * Barras de entrada e saída por dia (ou mês), com o projetado mais claro em cima do realizado, e a linha do acumulado
 * (issue 32). Passar o mouse mostra os valores exatos; a tabela abaixo do gráfico tem os mesmos números para teclado e
 * leitor de tela.
 */
export function GraficoDoFluxo({ pontos }: { pontos: PontoDoGrafico[] }) {
  return (
    <div className="overflow-x-auto">
      <ChartContainer config={config} className="aspect-auto h-64 w-full min-w-[640px]" aria-hidden>
        <ComposedChart data={pontos} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="15%">
          <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
          <YAxis yAxisId="barras" hide domain={[0, "dataMax"]} />
          <YAxis yAxisId="linha" hide domain={["dataMin", "dataMax"]} />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={({ active, payload }) => {
              const d = active ? (payload?.[0]?.payload as PontoDoGrafico | undefined) : undefined;
              if (!d) return null;
              return (
                <TooltipDoGrafico titulo={d.rotulo}>
                  <p>Entradas {d.texto.entradas}</p>
                  <p>Saídas {d.texto.saidas}</p>
                  <p className="font-medium">Resultado {d.texto.resultado}</p>
                  <p className="opacity-80">Acumulado {d.texto.acumulado}</p>
                  {d.texto.projetado && <p className="opacity-80">Inclui projetado (em aberto)</p>}
                </TooltipDoGrafico>
              );
            }}
          />
          <Bar yAxisId="barras" dataKey="entradasRealizadas" stackId="e" fill="var(--color-entradas)" />
          <Bar yAxisId="barras" dataKey="entradasProjetadas" stackId="e" fill="var(--color-entradas)" fillOpacity={OPACIDADE_DO_PROJETADO} radius={[4, 4, 0, 0]} />
          <Bar yAxisId="barras" dataKey="saidasRealizadas" stackId="s" fill="var(--color-saidas)" />
          <Bar yAxisId="barras" dataKey="saidasProjetadas" stackId="s" fill="var(--color-saidas)" fillOpacity={OPACIDADE_DO_PROJETADO} radius={[4, 4, 0, 0]} />
          <Line yAxisId="linha" dataKey="acumulado" type="monotone" stroke="var(--color-acumulado)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ChartContainer>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(["entradas", "saidas"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: config[k].color }} aria-hidden />
            {config[k].label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4" style={{ background: config.acumulado.color }} aria-hidden />
          Acumulado
        </span>
        <span>Barra clara: projetado (em aberto)</span>
      </p>
    </div>
  );
}
