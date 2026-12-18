"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { TooltipDoGrafico } from "@/components/tooltip-do-grafico";
import type { Unidade } from "@/painel/indicador-em-foco";

/** Um mês da tendência: `numero` só para a altura; o texto exato vem do servidor (ADR-0004). */
export type PontoDoIndicador = {
  mes: string;
  rotulo: string;
  numero: number | null;
  valor: string;
  escolhido: boolean;
};

const config = {
  numero: { label: "Indicador", color: "var(--chart-4)" },
} satisfies ChartConfig;

const compacto = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** O eixo é só referência de escala: arredonda forte e deixa o número exato para o tooltip e a tabela. */
function rotuloDoEixo(unidade: Unidade, n: number): string {
  if (unidade === "reais") return `R$ ${compacto.format(n)}`;
  if (unidade === "porcento") return `${compacto.format(n)}%`;
  if (unidade === "dias") return `${Math.round(n)} d`;
  return compacto.format(n);
}

/**
 * A tendência do indicador escolhido nos últimos meses (issue 54). O mês selecionado ganha o ponto cheio; mês sem dado
 * fica como buraco na linha, sem zero inventado.
 */
export function GraficoDoIndicador({
  pontos,
  unidade,
  rotulo,
}: {
  pontos: PontoDoIndicador[];
  unidade: Unidade;
  rotulo: string;
}) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-56 w-full"
      aria-hidden
    >
      <LineChart
        data={pontos}
        margin={{ top: 12, right: 12, bottom: 0, left: 4 }}
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="rotulo"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
        />
        <YAxis
          width={64}
          tickLine={false}
          axisLine={false}
          tickCount={4}
          domain={["auto", "auto"]}
          tickFormatter={(n: number) => rotuloDoEixo(unidade, n)}
        />
        <ChartTooltip
          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            const p = active
              ? (payload?.[0]?.payload as PontoDoIndicador | undefined)
              : undefined;
            if (!p) return null;
            return (
              <TooltipDoGrafico titulo={p.rotulo}>
                <p>
                  {rotulo}: {p.valor}
                </p>
              </TooltipDoGrafico>
            );
          }}
        />
        <Line
          dataKey="numero"
          type="monotone"
          stroke="var(--color-numero)"
          strokeWidth={2.5}
          connectNulls={false}
          isAnimationActive={false}
          dot={({ cx, cy, payload, index }) =>
            cx == null ||
            cy == null ||
            (payload as PontoDoIndicador).numero === null ? (
              <g key={index} />
            ) : (
              <circle
                key={index}
                cx={cx}
                cy={cy}
                r={(payload as PontoDoIndicador).escolhido ? 5 : 3}
                fill={
                  (payload as PontoDoIndicador).escolhido
                    ? "var(--color-numero)"
                    : "var(--background)"
                }
                stroke="var(--color-numero)"
                strokeWidth={2}
              />
            )
          }
        />
      </LineChart>
    </ChartContainer>
  );
}
