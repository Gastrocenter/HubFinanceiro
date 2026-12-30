"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Info, MoreHorizontal, X } from "lucide-react";
import { cn } from "cn";
import { colunasDe, DadoDoCartao, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Status } from "@/components/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatarReais } from "@/dominio/formatar-reais";
import { somarValores } from "@/dominio/valor";
import type { FiltrosDeContas } from "@/contas/filtros";
import { rotuloDaForma, SEM_FORMA } from "@/contas/forma";
import type { Etapa } from "@/contas/etapa";
import type { PrazoDaConta } from "@/contas/prazo";
import { podeAprovar as aprovavel, type EstadoDaContaNoOmie } from "@/omie/estado-da-conta";
import { ConfirmarEnvio } from "../../omie/confirmar-envio";
import { CancelarNoOmie } from "./cancelar-no-omie";
import { AprovarConta, AprovarSelecionadas, DevolverConta, type ContaParaAprovar } from "./aprovar-contas";
import { DetalheDaConta } from "./detalhe-da-conta";
import { EditarContaDoHub, ExcluirContaDoHub, type OpcoesDaContaDoHub } from "./conta-do-hub";
import { PainelDeFiltros, type OpcaoDeStatus } from "./painel-de-filtros";
import type { ContaDoHub } from "@/contas/conta-do-hub";

export type ContaDaTabela = {
  id: string;
  /** Datas ISO para ordenar; o texto é o que aparece. */
  entrada: string;
  entradaTexto: string;
  vencimento: string;
  vencimentoTexto: string;
  efetivacao: string;
  efetivacaoTexto: string;
  numero: string;
  pessoa: string;
  /** Unidade da conta pela raiz do código do plano ("Stella Central", "Sabin" ou "Caixa"). */
  unidade: string;
  categoria: string;
  item: string;
  /** Texto exato (ADR-0004). */
  valor: string;
  /** O valor pago ou recebido, em texto exato; null se ainda não foi. */
  efetivado: string | null;
  /** Forma de pagamento (`chaveDaForma`). */
  forma: string;
  natureza: "pagar" | "receber";
  /** Situação e Omie numa coluna só (`etapaDaConta`), ordenada pelo fluxo. */
  etapa: Etapa;
  /** "venceu há 5 dias", "vence amanhã": só em aberto e perto do vencimento (`prazoDoVencimento`). */
  prazo: PrazoDaConta | null;
  /** O estado no Omie, para as ações da linha (issue 51). */
  omie: EstadoDaContaNoOmie;
  /** Conta lançada no Hub (issue 52): os dados para editar e o que quem olha pode fazer (`mudancasDaContaDoHub`). */
  doHub: { conta: ContaDoHub; lancadaPorMim: boolean; editar: boolean; excluir: boolean } | null;
};

type Opcao = { slug: string; nome: string };

/** Um filtro de "Mais filtros" que está ligado, com o link que o tira. */
export type Etiqueta = { chave: string; rotulo: string; href: string };

const c = colunasDe<ContaDaTabela>();

type Envio = { nomeDoApp: Record<string, string>; appsLigados: string[] };

/** O envio aceita até 100 títulos de cada vez (`MAXIMO_POR_ENVIO`); uma conta é no máximo um título. */
const MAXIMO_POR_ENVIO = 100;

/** A conta que espera aprovação, pronta para os botões de aprovar e devolver. Quem lançou a conta não a aprova (ADR-0008). */
const paraAprovar = (conta: ContaDaTabela): ContaParaAprovar | null =>
  aprovavel(conta.omie) && !conta.doHub?.lancadaPorMim ? { chave: conta.omie.chave, valor: conta.omie.valor, pessoa: conta.pessoa } : null;

/** A conta pode ir ao Omie agora: pronta, com erro ou mudou, de um app com o envio ligado. */
function enviavel(conta: ContaDaTabela, envio: Envio | undefined): boolean {
  const e = conta.omie;
  const app = e.estado === "aprovada" || e.estado === "erro" || e.estado === "mudou" || e.estado === "excluida" ? e.app : null;
  return Boolean(envio && app && envio.appsLigados.includes(app));
}

/** O selo do status e, quando houver, o detalhe num ícone de informação (30/12/2026). */
function StatusDaConta({ etapa }: { etapa: Etapa }) {
  return (
    <span className="inline-flex max-w-64 items-center gap-1">
      <Status tom={etapa.tom}>{etapa.rotulo}</Status>
      {etapa.detalhe && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Detalhe do status ${etapa.rotulo}: ${etapa.detalhe}`}
              className="size-5 text-muted-foreground"
            >
              <Info className="size-3.5" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-72 text-pretty">
            {etapa.detalhe}
          </TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}

/**
 * A ação da linha: um botão com o próximo passo da etapa (Aprovar, Enviar ou Comprovante), conforme a permissão de quem
 * olha, e o menu "⋯" com o resto (Devolver, Excluir ou cancelar no Omie). Nada aparece só no hover: teclado e toque usam
 * os mesmos botões.
 */
function AcaoDaConta({ conta, envio, podeAprovar, opcoesDoHub }: {
  conta: ContaDaTabela; envio?: Envio; podeAprovar: boolean; opcoesDoHub?: OpcoesDaContaDoHub;
}) {
  const [dialogo, setDialogo] = useState<"devolver" | "cancelar" | "editar" | "excluir" | null>(null);
  const e = conta.omie;
  const aprovar = podeAprovar ? paraAprovar(conta) : null;
  const enviar = enviavel(conta, envio);
  const comprovante = e.estado === "enviada" && e.chave && e.pagoEm ? e.chave : null;
  const devolver = aprovar && e.estado === "esperando" ? aprovar : null;
  const cancelar = enviar && e.estado === "mudou" ? e.chave : null;
  const editar = conta.doHub?.editar && opcoesDoHub ? conta.doHub.conta : null;
  const excluir = Boolean(conta.doHub?.excluir);
  const menu = Boolean(devolver || cancelar || editar || excluir);
  const descricao = `${conta.pessoa}, ${formatarReais(conta.valor)}`;

  const principal = aprovar ? (
    <AprovarConta conta={aprovar} />
  ) : enviar && envio ? (
    <ConfirmarEnvio
      escolha={{ contas: [Number(conta.id)] }}
      nomeDoApp={envio.nomeDoApp}
      rotulo={e.estado === "aprovada" ? "Enviar" : "Enviar de novo"}
      variant="outline"
    />
  ) : comprovante ? (
    // O comprovante anexado no título no Omie, numa aba nova (issue 28).
    <Button asChild variant="outline" size="sm">
      <a href={`/omie/comprovante?chave=${encodeURIComponent(comprovante)}`} target="_blank" rel="noopener" aria-label={`Comprovante do Omie de ${descricao}`}>
        Comprovante
      </a>
    </Button>
  ) : null;

  if (!principal && !menu) return null;
  return (
    <span className="flex shrink-0 items-center justify-end gap-1">
      {principal}
      {menu && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Mais ações para ${descricao}`}>
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {editar && <DropdownMenuItem onSelect={() => setDialogo("editar")}>Editar…</DropdownMenuItem>}
            {excluir && (
              <DropdownMenuItem variant="destructive" onSelect={() => setDialogo("excluir")}>
                Excluir…
              </DropdownMenuItem>
            )}
            {devolver && <DropdownMenuItem onSelect={() => setDialogo("devolver")}>Devolver…</DropdownMenuItem>}
            {cancelar && (
              <DropdownMenuItem variant="destructive" onSelect={() => setDialogo("cancelar")}>
                {conta.natureza === "pagar" ? "Excluir" : "Cancelar"} no Omie…
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {editar && opcoesDoHub && (
        <EditarContaDoHub
          id={conta.id}
          conta={editar}
          numero={conta.numero}
          opcoes={opcoesDoHub}
          aberto={dialogo === "editar"}
          setAberto={(v) => setDialogo(v ? "editar" : null)}
        />
      )}
      {excluir && (
        <ExcluirContaDoHub
          id={conta.id}
          numero={conta.numero}
          pessoa={conta.pessoa}
          valor={conta.valor}
          aberto={dialogo === "excluir"}
          setAberto={(v) => setDialogo(v ? "excluir" : null)}
        />
      )}
      {devolver && <DevolverConta conta={devolver} aberto={dialogo === "devolver"} setAberto={(v) => setDialogo(v ? "devolver" : null)} />}
      {cancelar && (
        <CancelarNoOmie
          chave={cancelar}
          natureza={conta.natureza}
          pessoa={conta.pessoa}
          valor={conta.valor}
          aberto={dialogo === "cancelar"}
          setAberto={(v) => setDialogo(v ? "cancelar" : null)}
        />
      )}
    </span>
  );
}

/** A etiqueta da conta lançada no Hub (issue 52), ao lado do fornecedor. */
function SeloDoHub() {
  return <Badge variant="secondary" className="mr-1.5">Hub</Badge>;
}

/** O nome, que abre o pop-up da conta: é o caminho do teclado; o clique em qualquer ponto da linha faz o mesmo. */
function NomeQueAbre({ conta, aoAbrir, className }: { conta: ContaDaTabela; aoAbrir: (id: string) => void; className?: string }) {
  return (
    <Button
      variant="link"
      onClick={() => aoAbrir(conta.id)}
      aria-haspopup="dialog"
      data-abre-conta={conta.id}
      aria-label={`Ver detalhes: ${conta.pessoa}, ${formatarReais(conta.valor)}`}
      className={cn("h-auto min-h-6 justify-start p-0 text-left font-[inherit] whitespace-normal text-foreground", className)}
    >
      <span className="line-clamp-2">
        {conta.doHub && <SeloDoHub />}
        {conta.pessoa}
      </span>
    </Button>
  );
}

/** A data de vencimento e, embaixo, o prazo em cor só quando está perto ou passou. */
function Vencimento({ conta }: { conta: ContaDaTabela }) {
  return (
    <span className="inline-flex flex-col">
      <span className="tabular-nums">{conta.vencimentoTexto}</span>
      {conta.prazo && (
        <span
          className={cn(
            "text-xs font-medium",
            conta.prazo.tom === "erro" ? "text-[color-mix(in_srgb,var(--destructive)_75%,var(--foreground))]" : "text-foreground",
          )}
        >
          {conta.prazo.texto}
        </span>
      )}
    </span>
  );
}

/**
 * A barra das linhas marcadas: quantas, o total e o que dá para fazer com elas (aprovar, enviar), cada botão com quantas
 * vão. O total soma por `somarValores` os valores que o banco devolveu (exceção de CODING_STANDARDS.md).
 */
function BarraDeSelecao({ linhas, limpar, podeAprovar, envio, envioEmMassa }: {
  linhas: ContaDaTabela[]; limpar: () => void; podeAprovar: boolean; envio?: Envio; envioEmMassa: React.ReactNode;
}) {
  if (linhas.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">
          Marque contas para {podeAprovar && envio ? "aprovar ou enviar" : podeAprovar ? "aprovar" : "enviar"} várias de uma vez.
        </p>
        <div className="flex flex-wrap items-center gap-2">{envioEmMassa}</div>
      </div>
    );
  }
  const aprovar = podeAprovar ? linhas.map(paraAprovar).filter((x): x is ContaParaAprovar => x !== null) : [];
  const enviar = envio ? linhas.filter((l) => enviavel(l, envio)).map((l) => Number(l.id)) : [];
  const lote = enviar.slice(0, MAXIMO_POR_ENVIO);
  return (
    <div role="region" aria-label="Contas marcadas" className="flex flex-wrap items-center gap-2 rounded-2xl bg-accent px-4 py-2 text-sm">
      <span className="font-medium tabular-nums" aria-live="polite">
        {linhas.length} {linhas.length === 1 ? "marcada" : "marcadas"} · {formatarReais(somarValores(linhas.map((l) => l.valor)))}
      </span>
      <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
        {aprovar.length > 0 && <AprovarSelecionadas contas={aprovar} aoConcluir={limpar} />}
        {envio && lote.length > 0 && (
          <ConfirmarEnvio escolha={{ contas: lote }} nomeDoApp={envio.nomeDoApp} rotulo={`Enviar · ${lote.length}`} aoConcluir={limpar} />
        )}
        {enviar.length > lote.length && (
          <span className="text-muted-foreground">Vão as primeiras {lote.length} de {enviar.length}.</span>
        )}
        <Button variant="ghost" size="sm" onClick={limpar}>
          <X data-icon="inline-start" aria-hidden />
          Limpar
        </Button>
      </span>
    </div>
  );
}

export function TabelaDeContas({ contas, natureza, caminho, filtros, hoje, categorias, status, formas, etiquetas, rotuloEfetivacao, rotuloEfetivada, rotuloPessoa, envio, envioEmMassa, podeAprovar = false, opcoesDoHub, limparFiltros }: {
  contas: ContaDaTabela[];
  natureza: "pagar" | "receber";
  caminho: string;
  filtros: FiltrosDeContas;
  hoje: string;
  categorias: Opcao[];
  /** Os status no Omie com quantas contas cada um tem, para o painel "Filtros". */
  status: OpcaoDeStatus[];
  /** As formas de pagamento das contas do período, para o painel "Filtros". */
  formas: OpcaoDeStatus[];
  etiquetas: Etiqueta[];
  rotuloEfetivacao: string;
  rotuloEfetivada: string;
  rotuloPessoa: string;
  /** Quem tem `enviar_omie`, com algum app ligado, envia da linha ou marcando várias (issue 51). */
  envio?: Envio;
  /** "Enviar todas as prontas" (issue 57), junto de onde se marca para enviar. */
  envioEmMassa: React.ReactNode;
  /** Quem tem `aprovar_despesa`, na tela de contas a pagar: aprova na linha ou marcando várias (21/12/2026). */
  podeAprovar?: boolean;
  /** Quem tem `lancar_despesa`: as opções do formulário para editar as contas que lançou no Hub (issue 52). */
  opcoesDoHub?: OpcoesDaContaDoHub;
  /** O link sem nenhum filtro, para a barra e para a tabela vazia; null quando já não há filtro. */
  limparFiltros: string | null;
}) {
  // Pelo id: depois de aprovar ou enviar, o pop-up mostra a conta como ela ficou.
  const [aberta, setAberta] = useState<string | null>(null);
  const contaAberta = contas.find((l) => l.id === aberta) ?? null;
  const colunas = useMemo(() => {
    const data = (id: "entrada" | "efetivacao", titulo: string) =>
      c.accessor(id, {
        meta: { rotulo: titulo },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo={titulo} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original[`${id}Texto`]}</span>,
        sortFn: "text",
        enableGlobalFilter: false,
      });
    return c.columns([
      c.accessor("vencimento", {
        meta: { rotulo: "Vencimento" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Vencimento" />,
        cell: ({ row }) => <Vencimento conta={row.original} />,
        sortFn: "text",
        enableGlobalFilter: false,
      }),
      data("entrada", "Entrada"),
      data("efetivacao", rotuloEfetivacao),
      c.accessor("numero", {
        meta: { rotulo: "Nº" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Nº" />,
        cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
        sortFn: "alphanumeric",
      }),
      c.accessor("pessoa", {
        meta: { rotulo: rotuloPessoa },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo={rotuloPessoa} />,
        cell: ({ row }) => <NomeQueAbre conta={row.original} aoAbrir={setAberta} className="max-w-64" />,
      }),
      c.accessor("unidade", {
        meta: { rotulo: "Unidade" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Unidade" />,
        sortFn: "text",
      }),
      c.accessor("categoria", {
        meta: { rotulo: "Categoria e item" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Categoria" />,
        cell: ({ row }) => (
          <span className="inline-flex max-w-40 flex-col">
            <span className="truncate" title={row.original.categoria}>{row.original.categoria}</span>
            <span className="truncate text-xs text-muted-foreground" title={row.original.item}>{row.original.item}</span>
          </span>
        ),
      }),
      c.accessor("item", {
        meta: { rotulo: "Item (coluna própria)" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Item" />,
      }),
      c.accessor((l) => rotuloDaForma(l.forma), {
        id: "forma",
        meta: { rotulo: natureza === "pagar" ? "Forma de pagamento" : "Forma de recebimento" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Forma" />,
        cell: ({ row }) => (
          <span className={cn("block w-22 whitespace-normal", row.original.forma === SEM_FORMA && "text-muted-foreground")}>{rotuloDaForma(row.original.forma)}</span>
        ),
        sortFn: "text",
      }),
      c.accessor("valor", {
        meta: { rotulo: "Valor", alinhar: "direita" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Valor" />,
        cell: ({ getValue }) => formatarReais(getValue()),
        sortFn: "valorExato",
        enableGlobalFilter: false,
      }),
      c.accessor((l) => l.etapa.ordem, {
        id: "status",
        meta: { rotulo: "Status" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Status" />,
        cell: ({ row }) => <StatusDaConta etapa={row.original.etapa} />,
        sortFn: "basic",
        enableGlobalFilter: false,
      }),
      c.display({
        id: "acao",
        meta: { rotulo: "Ação", alinhar: "direita" },
        header: () => <span className="sr-only">Ação</span>,
        cell: ({ row }) => <AcaoDaConta conta={row.original} envio={envio} podeAprovar={podeAprovar} opcoesDoHub={opcoesDoHub} />,
        enableHiding: false,
      }),
    ]);
  }, [natureza, rotuloEfetivacao, rotuloPessoa, envio, podeAprovar, opcoesDoHub]);

  const selecionavel = podeAprovar || Boolean(envio);
  return (
    <TooltipProvider delayDuration={150}>
    <DataTable
      columns={colunas}
      data={contas}
      getRowId={(l) => l.id}
      selecionavel={selecionavel}
      podeSelecionar={(l) => (podeAprovar && paraAprovar(l) !== null) || enviavel(l, envio)}
      barraDeSelecao={
        selecionavel
          ? (linhas, limpar) => <BarraDeSelecao linhas={linhas} limpar={limpar} podeAprovar={podeAprovar} envio={envio} envioEmMassa={envioEmMassa} />
          : undefined
      }
      busca={{ placeholder: `Buscar por ${rotuloPessoa.toLowerCase()}, nº ou item` }}
      filtros={
        <>
          {etiquetas.map((a) => (
            <Button key={a.chave} asChild variant="secondary" size="sm">
              <Link href={a.href} scroll={false} aria-label={`Tirar o filtro ${a.rotulo}`}>
                {a.rotulo}
                <X data-icon="inline-end" aria-hidden />
              </Link>
            </Button>
          ))}
          {limparFiltros && (
            <Button asChild variant="ghost" size="sm">
              <Link href={limparFiltros} scroll={false}>
                Limpar filtros
              </Link>
            </Button>
          )}
          <div className="ml-auto">
            <PainelDeFiltros
              caminho={caminho}
              filtros={filtros}
              hoje={hoje}
              ligados={etiquetas.length}
              rotuloEfetivacao={rotuloEfetivacao}
              rotuloEfetivada={rotuloEfetivada}
              rotuloPessoa={rotuloPessoa}
              status={status}
              formas={formas}
              rotuloDaForma={natureza === "pagar" ? "Forma de pagamento" : "Forma de recebimento"}
              categorias={categorias}
            />
          </div>
        </>
      }
      escolherColunas
      colunasOcultas={["entrada", "efetivacao", "numero", "item", "unidade", ...(natureza === "receber" ? ["forma"] : [])]}
      guardarColunasEm={`colunas-das-contas-a-${natureza}`}
      cabecalhoFixo
      atalhos
      tamanhoPagina={50}
      densidade="compacta"
      aoAbrirLinha={(l) => setAberta(l.id)}
      cartao={(l) => (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <NomeQueAbre conta={l} aoAbrir={setAberta} className="min-w-0 shrink font-medium" />
            <span className="shrink-0 font-medium tabular-nums">{formatarReais(l.valor)}</span>
          </div>
          <DadoDoCartao rotulo="Vencimento">
            <Vencimento conta={l} />
          </DadoDoCartao>
          <DadoDoCartao rotulo="Categoria">
            {l.categoria} · {l.item}
          </DadoDoCartao>
          <DadoDoCartao rotulo="Forma">{rotuloDaForma(l.forma)}</DadoDoCartao>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <StatusDaConta etapa={l.etapa} />
            <AcaoDaConta conta={l} envio={envio} podeAprovar={podeAprovar} opcoesDoHub={opcoesDoHub} />
          </div>
        </div>
      )}
      vazio={limparFiltros ? "Nenhuma conta com esses filtros. Use “Limpar filtros” para ver as outras." : "Nenhuma conta neste período."}
    />
    <DetalheDaConta
      conta={contaAberta}
      aoFechar={() => setAberta(null)}
      rotuloEfetivacao={rotuloEfetivacao}
      rotuloPessoa={rotuloPessoa}
      acoes={contaAberta && <AcaoDaConta conta={contaAberta} envio={envio} podeAprovar={podeAprovar} opcoesDoHub={opcoesDoHub} />}
    />
    </TooltipProvider>
  );
}
