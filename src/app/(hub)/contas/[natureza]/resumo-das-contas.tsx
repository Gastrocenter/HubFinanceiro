"use client";

import { useState } from "react";
import { CalendarClock, ChevronDown, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatarReais } from "@/dominio/formatar-reais";
import type { ResumoDeContas } from "@/contas/resumo-contas";
import type { Natureza } from "@/contas/consultar-contas";

const contas = (n: number) => `${n} ${n === 1 ? "conta" : "contas"}`;

/**
 * O resumo do que está na tabela (31/12/2026): três blocos pastel — pago ou recebido, a vencer e vencido — na mesma
 * fileira, só para leitura. O período fica no ícone de informação ao lado de "Resumo". Fica visível por padrão e o
 * botão esconde ou mostra o quadro. Vencido não entra duas vezes.
 */
export function ResumoDasContas({
  periodo,
  natureza,
  resumo,
  rotuloDoRecorte,
}: {
  periodo: string;
  natureza: Natureza;
  resumo: ResumoDeContas;
  /** "no mês" ou "no período", para as frases dos blocos. */
  rotuloDoRecorte: string;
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
  const classeDoBloco = "min-w-[11.5rem] flex-1 basis-0 snap-start p-3 sm:p-4";
  const classeDoValor = "text-lg sm:text-xl xl:text-[1.75rem]";

  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <h2 className="font-heading text-base font-medium">Resumo</h2>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Período do resumo: ${periodo}`}>
                <Info aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="tabular-nums">{periodo}</TooltipContent>
          </Tooltip>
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
          <BlocoDoMes
            fundo="rosa"
            titulo={pagoOuRecebido}
            Icone={CircleCheck}
            valor={formatarReais(resumo.efetivado)}
            className={classeDoBloco}
            valorClassName={classeDoValor}
          >
            {textoEfetivado} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes
            fundo="azul"
            titulo="A vencer"
            Icone={CalendarClock}
            valor={formatarReais(resumo.aVencer)}
            className={classeDoBloco}
            valorClassName={classeDoValor}
          >
            {textoAVencer} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes
            fundo="amarelo"
            titulo="Vencido"
            Icone={TriangleAlert}
            valor={formatarReais(resumo.vencido)}
            className={classeDoBloco}
            valorClassName={classeDoValor}
          >
            {textoVencido} {rotuloDoRecorte}
          </BlocoDoMes>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
