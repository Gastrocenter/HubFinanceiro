"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { Bar, BarChart, Cell, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";

/** Uma barra: o número só desenha; o texto (do valor exato, formatado no servidor) é o que se lê (ADR-0004). */
export type BarraDeReceita = {
  mes: string;
  rotulo: string;
  /** Centavos inteiros, zero se negativo: só a altura da barra, nunca conta nem texto. */
  altura: number;
  /** "R$ 566.865,90", da soma exata no banco. */
  texto: string;
  emAndamento: boolean;
  href: string;
};

const config = { liquido: { label: "Receita líquida", color: "var(--chart-1)" } } satisfies ChartConfig;

/** Valor positivo pequeno ainda aparece (2 px); zero não. */
const alturaMinima = (altura: number | null | undefined) => ((altura ?? 0) > 0 ? 2 : 0);

/**
 * Receita líquida por mês em Recharts (issue 15). Passar o mouse mostra o valor e clicar em qualquer ponto da coluna abre
 * o mês. O teclado e o leitor de tela usam os links embaixo, um por barra, com o valor no rótulo e à vista no foco
 * (como no gráfico antigo); o desenho em si fica fora da ordem de foco. O mês em andamento leva listras, para não
 * parecer queda.
 */
export function BarrasDeReceita({ barras }: { barras: BarraDeReceita[] }) {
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
              <rect width="6" height="10" fill="var(--color-liquido)" />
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
                <div className="rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md">
                  <p className="font-medium">
                    {barra.rotulo}
                    {barra.emAndamento && " · em andamento"}
                  </p>
                  <p className="tabular-nums">{barra.texto}</p>
                </div>
              );
            }}
          />
          <Bar dataKey="altura" radius={[4, 4, 0, 0]} minPointSize={alturaMinima}>
            {barras.map((b) => (
              <Cell
                key={b.mes}
                fill={b.emAndamento ? `url(#${listras})` : "var(--color-liquido)"}
                stroke={b.emAndamento ? "var(--color-liquido)" : undefined}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
      <ol className="mt-2 flex border-t border-border pt-2" aria-label="Receita líquida por mês">
        {barras.map((b) => (
          <li key={b.mes} className="relative flex flex-1 justify-center">
            <Link
              href={b.href}
              aria-label={`${b.rotulo}${b.emAndamento ? " (em andamento)" : ""}: ${b.texto}`}
              className="group rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {b.rotulo}
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 rounded-lg bg-foreground px-2 py-1 whitespace-nowrap text-background tabular-nums shadow-md group-focus-visible:block"
              >
                {b.texto}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
