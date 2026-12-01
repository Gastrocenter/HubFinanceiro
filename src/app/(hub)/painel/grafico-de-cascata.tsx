"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bar, BarChart, Cell, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { TooltipDoGrafico } from "@/components/tooltip-do-grafico";

/** Um degrau: a faixa em centavos só desenha (geometria); o texto vem da soma exata no servidor (ADR-0004). */
export type DegrauDoGrafico = {
  chave: string;
  rotulo: string;
  tipo: "entrada" | "saida" | "subtotal";
  /** [de, até] em centavos, na ordem do menor para o maior. */
  faixa: [number, number];
  texto: string;
  /** Contas a pagar (ou a receber) filtrada pelo degrau; `null` nos subtotais. */
  href: string | null;
};

const config = {
  entrada: { label: "Entradas", color: "var(--chart-4)" },
  saida: { label: "Saídas", color: "var(--chart-2)" },
  subtotal: { label: "Resultado", color: "var(--chart-1)" },
} satisfies ChartConfig;

/**
 * Cascata do resultado (issue 18) em barras de faixa do Recharts: cada saída começa onde a anterior parou. No celular,
 * rola na horizontal. Passar o mouse mostra o valor exato; clicar num degrau (ou no rótulo dele, que é um link e serve
 * ao teclado) abre as contas da categoria.
 */
export function GraficoDeCascata({ degraus }: { degraus: DegrauDoGrafico[] }) {
  const router = useRouter();
  const largura = Math.max(640, degraus.length * 72);
  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: largura }}>
        <ChartContainer config={config} className="aspect-auto h-72 w-full" aria-hidden>
          <BarChart
            data={degraus}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="15%"
            onClick={(estado) => {
              const d = degraus[Number(estado?.activeTooltipIndex)];
              if (d?.href) router.push(d.href);
            }}
          >
            <XAxis dataKey="rotulo" hide />
            <YAxis hide domain={["dataMin", "dataMax"]} />
            <ReferenceLine y={0} stroke="var(--border)" />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as DegrauDoGrafico | undefined) : undefined;
                if (!d) return null;
                return (
                  <TooltipDoGrafico titulo={d.rotulo}>
                    <p>
                      {d.tipo === "saida" ? "− " : ""}
                      {d.texto}
                    </p>
                  </TooltipDoGrafico>
                );
              }}
            />
            <Bar dataKey="faixa" radius={2} minPointSize={2}>
              {degraus.map((d) => (
                <Cell key={d.chave} fill={`var(--color-${d.tipo})`} className={d.href ? "cursor-pointer" : undefined} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
        <ol className="mt-2 flex border-t border-border pt-2" aria-label="Degraus da cascata">
          {degraus.map((d) => (
            <li key={d.chave} className="flex flex-1 flex-col items-center px-0.5 text-center text-xs">
              {d.href ? (
                <Link
                  href={d.href}
                  className="rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  aria-label={`${d.rotulo}: ${d.tipo === "saida" ? "menos " : ""}${d.texto}`}
                >
                  {d.rotulo}
                </Link>
              ) : (
                <span className="font-semibold">{d.rotulo}</span>
              )}
              <span className="mt-0.5 tabular-nums text-muted-foreground">
                {d.tipo === "saida" ? "−" : ""}
                {d.texto}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
