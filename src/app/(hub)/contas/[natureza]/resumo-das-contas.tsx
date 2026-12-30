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
import type { Natureza } from "@/contas/consultar-contas";

const contas = (n: number) => `${n} ${n === 1 ? "conta" : "contas"}`;

/**
 * O resumo do que está na tabela (30/12/2026), no visual do finora: a rosca com o total e três blocos pastel — pago ou
 * recebido, a vencer e vencido — lado a lado na horizontal. Fica visível por padrão e o botão esconde ou mostra o
 * quadro, sem sair da tela. A rosca e os blocos vêm dos mesmos totais da tabela; vencido não entra duas vezes.
 */
export function ResumoDasContas({
  periodo,
  natureza,
  resumo,
  rotuloDoTotal,
  rotuloDoRecorte,
}: {
  periodo: string;
  natureza: Natureza;
  resumo: ResumoDeContas;
  /** "total do mês" quando o recorte é o mês inteiro; "total do período" nos outros filtros. */
  rotuloDoTotal: string;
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

  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-medium">Resumo</h2>
          <p className="text-sm text-muted-foreground tabular-nums">{periodo}</p>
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
        <div aria-live="polite" className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Rosca
            titulo={`Contas ${rotuloDoRecorte} pelo vencimento`}
            centro={formatarReaisCompacto(resumo.total)}
            centroCompleto={formatarReais(resumo.total)}
            legenda={rotuloDoTotal}
            fatias={[
              { rotulo: pagoOuRecebido, valor: resumo.efetivado, cor: "var(--chart-2)" },
              { rotulo: "A vencer", valor: resumo.aVencer, cor: "var(--chart-5)" },
              { rotulo: "Vencido", valor: resumo.vencido, cor: "var(--chart-3)" },
            ]}
          />
          <BlocoDoMes fundo="rosa" titulo={pagoOuRecebido} Icone={CircleCheck} valor={formatarReais(resumo.efetivado)}>
            {textoEfetivado} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes fundo="azul" titulo="A vencer" Icone={CalendarClock} valor={formatarReais(resumo.aVencer)}>
            {textoAVencer} {rotuloDoRecorte}
          </BlocoDoMes>
          <BlocoDoMes fundo="amarelo" titulo="Vencido" Icone={TriangleAlert} valor={formatarReais(resumo.vencido)}>
            {textoVencido} {rotuloDoRecorte}
          </BlocoDoMes>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
