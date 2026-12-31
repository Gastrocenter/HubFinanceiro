"use client";

import { useState } from "react";
import { CalendarClock, ChevronDown, CircleCheck, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { Rosca } from "@/components/rosca";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatarReais, formatarReaisCompacto } from "@/dominio/formatar-reais";
import type { ResumoDeContas } from "@/contas/resumo-contas";
import type { SituacaoDoFiltro } from "@/contas/filtros";
import type { Natureza } from "@/contas/consultar-contas";

const contas = (n: number) => `${n} ${n === 1 ? "conta" : "contas"}`;

export type LinksDoResumo = {
  efetivado: string;
  aVencer: string;
  vencido: string;
};

/**
 * O resumo do que está na tabela (30/12/2026), no visual do finora: a rosca com o total e três blocos pastel — pago ou
 * recebido, a vencer e vencido — sempre na mesma fileira. Em telas estreitas a fileira rola na horizontal para não
 * virar 2×2. Fica visível por padrão e o botão esconde ou mostra o quadro. A rosca e os blocos são links para o filtro
 * correspondente da tabela; vencido não entra duas vezes.
 */
export function ResumoDasContas({
  periodo,
  natureza,
  resumo,
  rotuloDoTotal,
  rotuloDoRecorte,
  links,
  situacaoAtiva,
}: {
  periodo: string;
  natureza: Natureza;
  resumo: ResumoDeContas;
  /** "total do mês" quando o recorte é o mês inteiro; "total do período" nos outros filtros. */
  rotuloDoTotal: string;
  /** "no mês" ou "no período", para as frases dos blocos. */
  rotuloDoRecorte: string;
  links: LinksDoResumo;
  /** Situação já aplicada na tabela, para destacar fatia e cartão; null com mais de uma ou nenhuma. */
  situacaoAtiva: SituacaoDoFiltro | null;
}) {
  const [aberto, setAberto] = useState(true);
  const pagoOuRecebido = natureza === "pagar" ? "Pago" : "Recebido";
  const textoEfetivado =
    resumo.contasEfetivadas === 0
      ? natureza === "pagar"
        ? "Nenhuma conta paga"
        : "Nenhuma conta recebida"
      : `${contas(resumo.contasEfetivadas)} ${natureza === "pagar" ? (resumo.contasEfetivadas === 1 ? "paga" : "pagas") : resumo.contasEfetivadas === 1 ? "recebida" : "recebidas"}`;
  const textoAVencer =
    resumo.contasAVencer === 0 ? "Nenhuma conta a vencer" : `${contas(resumo.contasAVencer)} a vencer`;
  const textoVencido =
    resumo.contasVencidas === 0
      ? "Nenhuma conta vencida"
      : `${contas(resumo.contasVencidas)} ${resumo.contasVencidas === 1 ? "vencida" : "vencidas"}`;

  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-medium">Resumo</h2>
          <p className="text-sm text-muted-foreground tabular-nums">{periodo}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Clique na rosca ou nos cartões para filtrar a tabela.</p>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground">
            {aberto ? "Ocultar resumo" : "Mostrar resumo"}
            <ChevronDown
              data-icon="inline-end"
              aria-hidden
              className={cn("transition-transform", aberto && "rotate-180")}
            />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <div
          aria-live="polite"
          className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-1 md:gap-4"
        >
          <Rosca
            className="min-w-[9.5rem] flex-1 basis-0 snap-start"
            titulo={`Contas ${rotuloDoRecorte} pelo vencimento`}
            centro={formatarReaisCompacto(resumo.total)}
            centroCompleto={formatarReais(resumo.total)}
            legenda={rotuloDoTotal}
            fatias={[
              {
                rotulo: pagoOuRecebido,
                valor: resumo.efetivado,
                cor: "var(--chart-2)",
                href: links.efetivado,
                ativa: situacaoAtiva === "efetivada",
              },
              {
                rotulo: "A vencer",
                valor: resumo.aVencer,
                cor: "var(--chart-5)",
                href: links.aVencer,
                ativa: situacaoAtiva === "aberta",
              },
              {
                rotulo: "Vencido",
                valor: resumo.vencido,
                cor: "var(--chart-3)",
                href: links.vencido,
                ativa: situacaoAtiva === "vencida",
              },
            ]}
          />
          <BlocoDoMes
            fundo="rosa"
            titulo={pagoOuRecebido}
            Icone={CircleCheck}
            valor={formatarReais(resumo.efetivado)}
            href={links.efetivado}
            scroll={false}
            ativa={situacaoAtiva === "efetivada"}
            className="min-w-[11.5rem] flex-1 basis-0 snap-start p-3 sm:p-4"
            valorClassName="text-lg sm:text-xl xl:text-[1.75rem]"
          >
            {textoEfetivado} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes
            fundo="azul"
            titulo="A vencer"
            Icone={CalendarClock}
            valor={formatarReais(resumo.aVencer)}
            href={links.aVencer}
            scroll={false}
            ativa={situacaoAtiva === "aberta"}
            className="min-w-[11.5rem] flex-1 basis-0 snap-start p-3 sm:p-4"
            valorClassName="text-lg sm:text-xl xl:text-[1.75rem]"
          >
            {textoAVencer} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes
            fundo="amarelo"
            titulo="Vencido"
            Icone={TriangleAlert}
            valor={formatarReais(resumo.vencido)}
            href={links.vencido}
            scroll={false}
            ativa={situacaoAtiva === "vencida"}
            className="min-w-[11.5rem] flex-1 basis-0 snap-start p-3 sm:p-4"
            valorClassName="text-lg sm:text-xl xl:text-[1.75rem]"
          >
            {textoVencido} {rotuloDoRecorte}
          </BlocoDoMes>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
