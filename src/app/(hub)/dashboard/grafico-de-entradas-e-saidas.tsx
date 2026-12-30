"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { cn } from "cn";
import { mudarSelecao } from "@/dominio/selecao";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { TooltipDoGrafico } from "@/components/tooltip-do-grafico";

/** Um mês: centavos só para a altura (geometria); os textos vêm da soma exata no servidor (ADR-0004). */
export type MesDoGrafico = {
  mes: string;
  rotulo: string;
  entradas: number;
  saidas: number;
  entradasStella: number;
  entradasSabin: number;
  entradasOutras: number;
  saidasStella: number;
  saidasSabin: number;
  saidasOutras: number;
  texto: { entradas: string; saidas: string; resultado: string; variacao: string | null };
  escolhido: boolean;
};

const config = {
  entradas: { label: "Entradas", color: "var(--chart-4)" },
  saidas: { label: "Saídas", color: "var(--chart-2)" },
  stella: { label: "Stella Central", color: "var(--chart-5)" },
  sabin: { label: "Sabin", color: "var(--chart-3)" },
  // Raiz do plano fora de 1, 2 e 3 (não é Stella nem Sabin). Não confundir com o convênio sem unidade da receita.
  outras: { label: "Outras", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Saída por unidade: mesma cor da unidade, mais clara, para não confundir com a entrada ao lado. */
const OPACIDADE_DA_SAIDA = 0.55;

/**
 * Barras de entradas e saídas por mês (issue 17). "Total" mostra as duas barras; "Por unidade" empilha cada uma por
 * Stella, Sabin e outras raízes do plano (só na aba Todas). Passar o mouse mostra os valores exatos e a variação do resultado;
 * clicar num mês (na barra ou no rótulo, que é um link e serve ao teclado) muda o período do painel.
 */
export function GraficoDeEntradasESaidas({ dados, hoje, porUnidadePossivel }: { dados: MesDoGrafico[]; hoje: string; porUnidadePossivel: boolean }) {
  const router = useRouter();
  const caminho = usePathname();
  const busca = useSearchParams();
  const [porUnidade, setPorUnidade] = useState(false);
  const vendoPorUnidade = porUnidadePossivel && porUnidade;
  const linkDoMes = (mes: string) => `${caminho}?${mudarSelecao(busca.toString(), { mes }, hoje)}`;

  return (
    <div>
      {porUnidadePossivel && (
        <div className="mb-3 flex gap-1" role="group" aria-label="Ver por">
          {([[false, "Total"], [true, "Por unidade"]] as const).map(([valor, rotulo]) => (
            <Button key={rotulo} size="sm" variant={porUnidade === valor ? "default" : "outline"} aria-pressed={porUnidade === valor} onClick={() => setPorUnidade(valor)}>
              {rotulo}
            </Button>
          ))}
        </div>
      )}
      <div className="min-w-0">
        <ChartContainer config={config} className="aspect-auto h-64 w-full min-w-0 cursor-pointer" aria-hidden>
          <BarChart
            data={dados}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="20%"
            onClick={(estado) => {
              const d = dados[Number(estado?.activeTooltipIndex)];
              if (d) router.push(linkDoMes(d.mes));
            }}
          >
            <XAxis dataKey="rotulo" hide />
            <YAxis hide domain={[0, "dataMax"]} />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as MesDoGrafico | undefined) : undefined;
                if (!d) return null;
                return (
                  <TooltipDoGrafico titulo={d.rotulo}>
                    <p>Entradas {d.texto.entradas}</p>
                    <p>Saídas {d.texto.saidas}</p>
                    <p className="font-medium">Resultado {d.texto.resultado}</p>
                    {d.texto.variacao && <p className="opacity-80">{d.texto.variacao}</p>}
                  </TooltipDoGrafico>
                );
              }}
            />
            {vendoPorUnidade ? (
              <>
                <Bar isAnimationActive={false} dataKey="entradasStella" stackId="entradas" fill="var(--color-stella)" />
                <Bar isAnimationActive={false} dataKey="entradasSabin" stackId="entradas" fill="var(--color-sabin)" />
                <Bar isAnimationActive={false} dataKey="entradasOutras" stackId="entradas" fill="var(--color-outras)" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="saidasStella" stackId="saidas" fill="var(--color-stella)" fillOpacity={OPACIDADE_DA_SAIDA} />
                <Bar isAnimationActive={false} dataKey="saidasSabin" stackId="saidas" fill="var(--color-sabin)" fillOpacity={OPACIDADE_DA_SAIDA} />
                <Bar isAnimationActive={false} dataKey="saidasOutras" stackId="saidas" fill="var(--color-outras)" fillOpacity={OPACIDADE_DA_SAIDA} radius={[4, 4, 0, 0]} />
              </>
            ) : (
              <>
                <Bar isAnimationActive={false} dataKey="entradas" fill="var(--color-entradas)" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="saidas" fill="var(--color-saidas)" radius={[4, 4, 0, 0]} />
              </>
            )}
          </BarChart>
        </ChartContainer>
        <ol className="mt-2 flex border-t border-border pt-2" aria-label="Meses: abrir o resultado do mês">
          {dados.map((d) => (
            <li key={d.mes} className="flex min-w-0 flex-1 justify-center">
              <Link
                href={linkDoMes(d.mes)}
                aria-current={d.escolhido ? "true" : undefined}
                aria-label={`${d.rotulo}: entradas ${d.texto.entradas}, saídas ${d.texto.saidas}, resultado ${d.texto.resultado}`}
                className={cn(
                  "rounded-md px-0.5 py-1 text-[0.7rem] sm:px-1 sm:text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  d.escolhido ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {/* No celular cabe só o nome do mês; o ano está no texto para o leitor de tela. */}
                <span className="sm:hidden">{d.rotulo.slice(0, 3)}</span>
                <span className="max-sm:hidden">{d.rotulo}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {vendoPorUnidade ? (
          <>
            {(["stella", "sabin", "outras"] as const).map((u) => (
              <span key={u} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: config[u].color }} aria-hidden />
                {config[u].label}
              </span>
            ))}
            <span>Barra cheia: entradas · clara: saídas</span>
          </>
        ) : (
          (["entradas", "saidas"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: config[k].color }} aria-hidden />
              {config[k].label}
            </span>
          ))
        )}
      </p>
    </div>
  );
}
