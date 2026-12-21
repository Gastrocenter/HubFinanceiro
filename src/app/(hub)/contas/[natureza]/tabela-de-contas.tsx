"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Filter } from "lucide-react";
import { cn } from "cn";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { alternar, comFiltros, SITUACOES, type FiltrosDeContas, type SituacaoDoFiltro } from "@/contas/filtros";
import { podeAprovar as aprovavel, rotuloDoEstado, type EstadoDaContaNoOmie } from "@/omie/estado-da-conta";
import { ConfirmarEnvio } from "../../omie/confirmar-envio";
import { CancelarNoOmie } from "./cancelar-no-omie";
import { AprovarConta, AprovarSelecionadas, DevolverConta, type ContaParaAprovar } from "./aprovar-contas";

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
  categoria: string;
  item: string;
  /** Texto exato (ADR-0004). */
  valor: string;
  situacao: SituacaoDoFiltro;
  /** De onde vem a baixa: do Omie (conta enviada, depois do corte) ou do ProDoctor (issue 28). */
  baixaPeloOmie: boolean;
  natureza: "pagar" | "receber";
  /** Aprovada, bloqueada (e o que falta), com erro, mudou ou no Omie (issue 51). */
  omie: EstadoDaContaNoOmie;
};

type Opcao = { slug: string; nome: string };

/**
 * Filtro no cabeçalho da coluna: escreve no endereço, o mesmo estado do painel e do menu de categorias (D-7).
 * Sem o filtro, a tabela mostraria só um recorte do que os cartões somam.
 */
function FiltroNoCabecalho({ titulo, opcoes, marcadas, hrefDe }: {
  titulo: string; opcoes: Opcao[]; marcadas: string[]; hrefDe: (proximas: string[]) => string;
}) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="-mx-2 h-7 px-2 text-xs font-medium text-muted-foreground hover:text-foreground">
          {titulo}
          <Filter className={cn("size-3.5", marcadas.length === 0 && "opacity-50")} aria-hidden />
          {marcadas.length > 0 && <span className="tabular-nums">· {marcadas.length}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
        <DropdownMenuLabel>Filtrar por {titulo.toLowerCase()}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {opcoes.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.slug}
            checked={marcadas.includes(o.slug)}
            onCheckedChange={() => router.push(hrefDe(alternar(marcadas, o.slug)))}
          >
            {o.nome}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const c = colunasDe<ContaDaTabela>();

type Envio = { nomeDoApp: Record<string, string>; appsLigados: string[] };

/** O envio aceita até 100 títulos de cada vez (`MAXIMO_POR_ENVIO`); uma conta é no máximo um título. */
const MAXIMO_DO_LOTE = 100;

/** A conta que espera aprovação, pronta para os botões de aprovar e devolver. */
const paraAprovar = (conta: ContaDaTabela): ContaParaAprovar | null =>
  aprovavel(conta.omie) ? { chave: conta.omie.chave, valor: conta.omie.valor, pessoa: conta.pessoa } : null;

/**
 * O estado da conta no Omie, o que falta ou o erro, e os botões de quem pode: Aprovar e Devolver para quem aprova (a conta
 * a pagar em aberto, desde 21/12/2026), Enviar para quem envia (issue 51).
 */
function EstadoNoOmie({ conta, envio, podeAprovar }: { conta: ContaDaTabela; envio?: Envio; podeAprovar: boolean }) {
  const e = conta.omie;
  const rotulo = rotuloDoEstado(e);
  if (e.estado === "fora" || e.estado === "desconhecida") return <span className="text-xs text-muted-foreground">{rotulo}</span>;
  const status =
    e.estado === "aprovada" ? (
      <Status tom="sucesso">{rotulo}</Status>
    ) : e.estado === "esperando" ? (
      <Status tom="info">{rotulo}</Status>
    ) : e.estado === "devolvida" ? (
      <Status tom="erro">{rotulo}</Status>
    ) : e.estado === "enviada" ? (
      <Status tom={e.pagoEm ? "sucesso" : "info"}>{rotulo}</Status>
    ) : e.estado === "erro" ? (
      <Status tom="erro">{rotulo}</Status>
    ) : e.estado === "mudou" ? (
      <Status tom="atencao">{rotulo}</Status>
    ) : (
      <Status tom="atencao">{rotulo}</Status>
    );
  const detalhe =
    e.estado === "esperando"
      ? e.falta
      : e.estado === "devolvida"
        ? [e.motivo ? `Motivo: ${e.motivo}` : null, e.decisao].filter(Boolean).join(" · ") || null
        : e.estado === "aprovada"
          ? (e.decisao ?? null)
          : e.estado === "bloqueada"
      ? e.motivo
      : e.estado === "erro"
        ? e.erro
        : e.estado === "mudou"
          ? "Envie de novo para atualizar o Omie, ou cancele lá."
          : e.estado === "enviada" && e.pagoEm
            ? `em ${formatarData(e.pagoEm)}`
            : null;
  const ligado = (app: string | null) => Boolean(envio && app && envio.appsLigados.includes(app));
  const enviavel = (e.estado === "aprovada" || e.estado === "erro" || e.estado === "mudou") && ligado(e.app);
  const aprovar = podeAprovar ? paraAprovar(conta) : null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      {status}
      {detalhe && (
        <span className="line-clamp-2 max-w-56 text-xs whitespace-normal text-muted-foreground" title={detalhe}>
          {detalhe}
        </span>
      )}
      {/* O comprovante anexado no título no Omie, numa aba nova (issue 28). */}
      {e.estado === "enviada" && e.chave && e.pagoEm && (
        <a
          href={`/omie/comprovante?chave=${encodeURIComponent(e.chave)}`}
          target="_blank"
          rel="noopener"
          className="text-xs underline underline-offset-4"
          aria-label={`Comprovante do Omie de ${conta.pessoa}, ${formatarReais(conta.valor)}`}
        >
          Comprovante
        </a>
      )}
      {aprovar && (
        <span className="flex flex-wrap gap-1.5">
          <AprovarConta conta={aprovar} />
          <DevolverConta conta={aprovar} />
        </span>
      )}
      {enviavel && envio && (
        <span className="flex flex-wrap gap-1.5">
          <ConfirmarEnvio
            escolha={{ contas: [Number(conta.id)] }}
            nomeDoApp={envio.nomeDoApp}
            rotulo={e.estado === "aprovada" ? "Enviar" : "Enviar de novo"}
          />
          {e.estado === "mudou" && <CancelarNoOmie chave={e.chave} natureza={conta.natureza} pessoa={conta.pessoa} valor={conta.valor} />}
        </span>
      )}
    </span>
  );
}

export function TabelaDeContas({ contas, caminho, filtros, hoje, categorias, rotuloEfetivacao, rotuloEfetivada, rotuloPessoa, envio, loteDoOmie, podeAprovar = false }: {
  contas: ContaDaTabela[];
  caminho: string;
  filtros: FiltrosDeContas;
  hoje: string;
  categorias: Opcao[];
  rotuloEfetivacao: string;
  rotuloEfetivada: string;
  rotuloPessoa: string;
  /** Quem tem `enviar_omie`, com algum app ligado, envia da linha ou em lote (issue 51). */
  envio?: Envio;
  /** As contas que podem ir agora, para o "Enviar todas as prontas". */
  loteDoOmie: number[];
  /** Quem tem `aprovar_despesa`, na tela de contas a pagar: aprova na linha ou marcando várias (21/12/2026). */
  podeAprovar?: boolean;
}) {
  const [marcadas, setMarcadas] = useState<ContaDaTabela[]>([]);
  const aprovarMarcadas = podeAprovar ? marcadas.map(paraAprovar).filter((c): c is ContaParaAprovar => c !== null) : [];
  const colunas = useMemo(() => {
    const situacoes: Opcao[] = [
      { slug: "aberta", nome: "Em aberto" },
      { slug: "vencida", nome: "Vencida" },
      { slug: "efetivada", nome: rotuloEfetivada },
    ];
    const data = (id: "entrada" | "vencimento" | "efetivacao", titulo: string) =>
      c.accessor(id, {
        meta: { rotulo: titulo },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo={titulo} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original[`${id}Texto`]}</span>,
        sortFn: "text",
        enableGlobalFilter: false,
      });
    return c.columns([
      data("entrada", "Entrada"),
      data("vencimento", "Vencimento"),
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
      }),
      c.accessor("categoria", {
        meta: { rotulo: "Categoria" },
        header: () => (
          <FiltroNoCabecalho
            titulo="Categoria"
            opcoes={categorias}
            marcadas={filtros.categorias}
            hrefDe={(proximas) => comFiltros(caminho, filtros, { categorias: proximas }, hoje)}
          />
        ),
      }),
      c.accessor("item", {
        meta: { rotulo: "Item" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Item" />,
      }),
      c.accessor("valor", {
        meta: { rotulo: "Valor", alinhar: "direita" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Valor" />,
        cell: ({ getValue }) => formatarReais(getValue()),
        sortFn: "valorExato",
        enableGlobalFilter: false,
      }),
      c.accessor("situacao", {
        meta: { rotulo: "Situação" },
        header: () => (
          <FiltroNoCabecalho
            titulo="Situação"
            opcoes={situacoes}
            marcadas={filtros.situacoes}
            hrefDe={(proximas) =>
              comFiltros(caminho, filtros, { situacoes: SITUACOES.filter((s) => proximas.includes(s)) }, hoje)
            }
          />
        ),
        cell: ({ row }) => {
          const origem = row.original.baixaPeloOmie ? "Omie" : "ProDoctor";
          const status =
            row.original.situacao === "efetivada" ? (
              <Status tom="sucesso">{rotuloEfetivada} em {row.original.efetivacaoTexto}</Status>
            ) : row.original.situacao === "vencida" ? (
              <Status tom="erro">Vencida</Status>
            ) : (
              <Status tom="neutro">Em aberto</Status>
            );
          return (
            <span className="inline-flex flex-col items-start gap-0.5" title={`Baixa pelo ${origem}`}>
              {status}
              <span className="text-xs text-muted-foreground">pelo {origem}</span>
            </span>
          );
        },
        enableGlobalFilter: false,
      }),
      c.accessor((l) => rotuloDoEstado(l.omie), {
        id: "omie",
        meta: { rotulo: "Omie" },
        header: ({ column }) => <DataTableColumnHeader column={column} titulo="Omie" />,
        cell: ({ row }) => <EstadoNoOmie conta={row.original} envio={envio} podeAprovar={podeAprovar} />,
      }),
    ]);
  }, [caminho, filtros, hoje, categorias, rotuloEfetivacao, rotuloEfetivada, rotuloPessoa, envio, podeAprovar]);

  const lote = loteDoOmie.slice(0, MAXIMO_DO_LOTE);
  return (
    <div className="flex flex-col gap-3">
    {podeAprovar && (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {aprovarMarcadas.length > 0 ? (
          <AprovarSelecionadas contas={aprovarMarcadas} />
        ) : (
          <span className="text-muted-foreground">Marque as contas esperando aprovação para aprovar várias de uma vez.</span>
        )}
      </div>
    )}
    {envio && loteDoOmie.length > 0 && (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <ConfirmarEnvio escolha={{ contas: lote }} nomeDoApp={envio.nomeDoApp} rotulo={`Enviar todas as prontas · ${lote.length}`} />
        <span className="text-muted-foreground">
          {loteDoOmie.length > lote.length
            ? `Vão as primeiras ${lote.length} de ${loteDoOmie.length}; o resto, no próximo lote.`
            : "Ou envie uma a uma pelo botão da linha."}
        </span>
      </div>
    )}
    <DataTable
      columns={colunas}
      data={contas}
      getRowId={(l) => l.id}
      selecionavel={podeAprovar}
      aoMudarSelecao={setMarcadas}
      busca={{ placeholder: `Buscar por ${rotuloPessoa.toLowerCase()}, nº, item…` }}
      escolherColunas
      tamanhoPagina={50}
      densidade="compacta"
      vazio="Nenhuma conta com esses filtros."
    />
    </div>
  );
}
