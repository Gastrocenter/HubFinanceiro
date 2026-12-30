"use client";

import { useEffect, useState } from "react";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarReais } from "@/dominio/formatar-reais";
import type { Dado, DetalheDoPopUp } from "@/contas/detalhe";
import type { ContaDaTabela } from "./tabela-de-contas";
import { lerDetalheDaConta } from "./acoes";

function Dados({ dados }: { dados: Dado[] }) {
  return dados.map((d) => (
    <div key={d.rotulo} className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{d.rotulo}</dt>
      <dd className="break-words tabular-nums">{d.valor}</dd>
    </div>
  ));
}

/** O que não vem na linha da tabela: lido ao abrir. Falhou, a pessoa tenta de novo sem perder o resto. */
function MaisDetalhes({ id }: { id: string }) {
  const [resposta, setResposta] = useState<{ detalhe: DetalheDoPopUp } | { erro: string } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let valendo = true;
    lerDetalheDaConta(id)
      .catch(() => ({ erro: "Não foi possível carregar o restante. Confira a internet e tente de novo." }))
      .then((r) => valendo && setResposta(r));
    return () => {
      valendo = false;
    };
  }, [id, tentativa]);

  if (resposta === null) {
    return (
      <div className="col-span-full grid grid-cols-2 gap-4" role="status" aria-label="Carregando o restante">
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        <Skeleton className="col-span-2 h-9" />
      </div>
    );
  }
  if ("erro" in resposta) {
    return (
      <div className="col-span-full flex flex-wrap items-center justify-between gap-2" role="alert">
        <span>{resposta.erro}</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setResposta(null);
            setTentativa((n) => n + 1);
          }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }
  const { historico, dados, ligadas } = resposta.detalhe;
  return (
    <>
      <Dados dados={dados} />
      {historico && (
        <div className="col-span-full flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">Histórico</dt>
          <dd className="break-words whitespace-pre-line">{historico}</dd>
        </div>
      )}
      {ligadas && (
        <div className="col-span-full flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{ligadas.titulo}</dt>
          {ligadas.contas.map((c) => (
            <dd key={c} className="tabular-nums">{c}</dd>
          ))}
        </div>
      )}
    </>
  );
}

/**
 * O pop-up com tudo da conta (pedido em 30/12/2026): abre pela linha ou pelo nome. O que já está na tabela aparece na hora;
 * o restante carrega em seguida. `acoes` são os mesmos botões da linha.
 */
export function DetalheDaConta({ conta, aoFechar, rotuloEfetivacao, rotuloPessoa, acoes }: {
  conta: ContaDaTabela | null;
  aoFechar: () => void;
  rotuloEfetivacao: string;
  rotuloPessoa: string;
  acoes: React.ReactNode;
}) {
  const daLinha: Dado[] = conta
    ? [
        { rotulo: "Vencimento", valor: [conta.vencimentoTexto, conta.prazo?.texto].filter(Boolean).join(" · ") },
        { rotulo: "Entrada", valor: conta.entradaTexto },
        ...(conta.efetivacao ? [{ rotulo: rotuloEfetivacao, valor: conta.efetivacaoTexto }] : []),
        ...(conta.efetivado ? [{ rotulo: conta.natureza === "pagar" ? "Valor pago" : "Valor recebido", valor: formatarReais(conta.efetivado) }] : []),
        { rotulo: "Categoria", valor: conta.categoria },
        { rotulo: "Item", valor: conta.item },
      ]
    : [];
  return (
    <Dialog open={conta !== null} onOpenChange={(v) => !v && aoFechar()}>
      {conta && (
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
          onCloseAutoFocus={(e) => {
            // Sem `DialogTrigger`, o foco se perderia: volta ao nome da conta (o da tabela ou o do cartão, o que está à vista).
            e.preventDefault();
            const nomes = document.querySelectorAll<HTMLElement>(`[data-abre-conta="${conta.id}"]`);
            [...nomes].find((n) => n.offsetParent !== null)?.focus();
          }}
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="text-lg leading-snug text-balance">
              <span className="sr-only">{rotuloPessoa}: </span>
              {conta.pessoa}
            </DialogTitle>
            <DialogDescription>
              Conta nº {conta.numero} · {conta.unidade}
              {conta.doHub && " · Lançada no Hub"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-2xl font-semibold tabular-nums">{formatarReais(conta.valor)}</span>
              <Status tom={conta.etapa.tom}>{conta.etapa.rotulo}</Status>
            </div>
            {conta.etapa.detalhe && <p className="text-muted-foreground">{conta.etapa.detalhe}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-4">
            <Dados dados={daLinha} />
            <MaisDetalhes key={conta.id} id={conta.id} />
          </dl>
          {acoes && <DialogFooter className="flex-row justify-end">{acoes}</DialogFooter>}
        </DialogContent>
      )}
    </Dialog>
  );
}
