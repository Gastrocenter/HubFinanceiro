import { Suspense, cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "cn";
import { formatarReais } from "@/dominio/formatar-reais";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { exigirAcesso } from "@/lib/sessao";
import { temPermissao } from "@/dominio/permissoes";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { comFiltros, filtrosAtivos, filtrosLigados, filtrosParaBusca, lerFiltros, semFiltros, type FiltrosDeContas } from "@/contas/filtros";
import { situacaoDaLinha } from "@/contas/visao-do-mes";
import { etapaDaConta } from "@/contas/etapa";
import { prazoDoVencimento } from "@/contas/prazo";
import {
  etapasDaFila,
  filtrosDoPrazo,
  mudancaDoPrazo,
  PRAZOS,
  prazoAtivo,
  rotuloDoPrazo,
  somarPorEtapa,
  type Prazo,
} from "@/contas/fila-de-trabalho";
import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hojeEmSaoPaulo, type Busca } from "@/dominio/selecao";
import { consultarContas, lerProntidaoParaOmie, lerTotais, type LinhaDoResumo, type Natureza, type TotaisDeContas } from "@/contas/consultar-contas";
import { lerProntidao, type ProntidaoDoBanco } from "@/omie/prontidao";
import { estadoDaContaNoOmie, passaNoFiltro, ROTULO_DO_FILTRO, type AprovacaoDaConta } from "@/omie/estado-da-conta";
import { lerEnviosDasContas } from "@/omie/repositorio-do-envio";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { PainelDeFiltros } from "./painel-de-filtros";
import { TabelaDeContas, type ContaDaTabela } from "./tabela-de-contas";

// O envio das contas marcadas (até 100 títulos, 120 chamadas por minuto por app) roda na action desta página (issue 51).
export const maxDuration = 300;

const TEXTOS: Record<Natureza, { titulo: string; efetivado: "Pago" | "Recebido"; efetivacao: string; pessoa: string }> = {
  pagar: { titulo: "Contas a pagar", efetivado: "Pago", efetivacao: "Pagamento", pessoa: "Fornecedor" },
  receber: { titulo: "Contas a receber", efetivado: "Recebido", efetivacao: "Recebimento", pessoa: "Cliente" },
};

const ehNatureza = (v: string): v is Natureza => v === "pagar" || v === "receber";

type Categoria = { slug: string; nome: string; linha: LinhaDoResumo; itens: LinhaDoResumo[] };

/** O resumo vem em ordem do banco: a linha da categoria (item nulo) e depois as dos seus itens. */
function agrupar(resumo: LinhaDoResumo[]): Categoria[] {
  const grupos: Categoria[] = [];
  for (const l of resumo) {
    if (l.item === null) grupos.push({ slug: l.categoria_slug, nome: l.categoria, linha: l, itens: [] });
    else grupos.at(-1)?.itens.push(l);
  }
  return grupos;
}

/** A aprovação da conta a pagar em aberto (21/12/2026), com o nome de quem decidiu. Sem ela, a conta não passa por aprovação. */
function aprovacaoDa(linha: ProntidaoDoBanco | undefined, nomes: Map<string, string>): AprovacaoDaConta | undefined {
  if (!linha?.aprovacao || !linha.chave || !linha.valor) return undefined;
  const quem = (linha.decidido_por && nomes.get(linha.decidido_por)) ?? "alguém";
  const quando = linha.decidido_em ? ` em ${formatarDataHora(linha.decidido_em)}` : "";
  return {
    chave: linha.chave,
    valor: linha.valor,
    situacao: linha.aprovacao,
    motivo: linha.motivo ?? null,
    decisao:
      linha.aprovacao === "aprovada" ? `Aprovada por ${quem}${quando}` : linha.aprovacao === "devolvida" ? `Devolvida por ${quem}${quando}` : null,
  };
}

/** Uma leitura por página: o menu de categorias (à esquerda) e a tabela (à direita) dividem a mesma consulta. */
const consultarDoEndereco = cache((natureza: Natureza, busca: string, hoje: string) =>
  consultarContas(criarClienteAdmin(), natureza, lerFiltros(new URLSearchParams(busca), hoje)),
);

type DaPagina = { natureza: Natureza; filtros: FiltrosDeContas; hoje: string };
const consultar = ({ natureza, filtros, hoje }: DaPagina) => consultarDoEndereco(natureza, filtrosParaBusca(filtros, hoje), hoje);

/** As categorias do período, mais as marcadas que não têm conta nele (para poder desmarcar). */
function opcoesDeCategoria(categorias: Categoria[], filtros: FiltrosDeContas) {
  return [
    ...categorias.map((c) => ({ slug: c.slug, nome: c.nome })),
    ...filtros.categorias.filter((s) => !categorias.some((c) => c.slug === s)).map((s) => ({ slug: s, nome: `${s} (sem contas)` })),
  ];
}

/** Um chip da fila: o nome, quantas contas e quanto. O escolhido fica marcado (`aria-current`), não só pela cor. */
function ChipDaFila({ href, ativo, rotulo, contas, valor }: { href: string; ativo: boolean; rotulo: string; contas?: number; valor?: string }) {
  return (
    <Link
      href={href}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "inline-flex items-baseline gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold",
        ativo ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
      )}
    >
      {rotulo}
      {contas !== undefined && (
        <span className={cn("font-normal tabular-nums", ativo ? "opacity-90" : "text-muted-foreground")}>
          {contas}
          {valor !== undefined && ` · ${formatarReais(valor)}`}
        </span>
      )}
    </Link>
  );
}

/** O número de cada prazo: quantas contas e o valor que importa nele (em aberto, vencido ou pago). */
function valorDoPrazo(p: Prazo, t: TotaisDeContas): string {
  return p === "vencidas" ? t.vencido : p === "pagas" ? t.efetivado : t.em_aberto;
}

/**
 * A fila de trabalho (22/12/2026), os filtros ligados e a tabela. A fila responde, nesta ordem, o que venceu ou vence logo,
 * o que espera aprovação, o que está pronto para o Omie, o que deu erro e o que foi pago. Os totais embaixo da fila são
 * sempre do que está na tabela.
 */
async function TabelaDoFiltro(props: DaPagina) {
  const { natureza, filtros, hoje } = props;
  const caminho = `/contas/${natureza}`;
  const t = TEXTOS[natureza];
  const { linhas, totais, resumo } = await consultar(props);
  const opcoes = opcoesDeCategoria(agrupar(resumo), filtros);
  const ativo = prazoAtivo(filtros);

  const db = criarClienteAdmin();
  // A mesma sessão da página (cache da requisição): quem aprova e quem envia, cada um com seus botões (issue 51).
  const sessao = await exigirAcesso("ver_contas");
  const ids = linhas.map((l) => l.id);
  const [prontidao, envios, mudaram, apps, totaisDosPrazos] = await Promise.all([
    lerProntidaoParaOmie(db, ids),
    lerEnviosDasContas(db, ids),
    // Os títulos enviados que mudaram no ProDoctor: a pendência aberta da Conferência (issue 51). São poucos.
    db
      .from("pendencias")
      .select("referencia")
      .eq("tipo", "titulo_do_omie_mudou")
      .eq("estado", "aberta")
      .then(({ data, error }) => {
        if (error) throw new Error(`ler títulos que mudaram: ${error.message}`);
        return new Set((data ?? []).map((p) => String(p.referencia)));
      }),
    db.from("omie_apps").select("codigo, nome, envio_ligado").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string; envio_ligado: boolean }[];
    }),
    // Os números dos prazos vêm do banco, pela mesma função dos totais; o do prazo escolhido já está em `totais`.
    Promise.all(PRAZOS.map((p) => (p === ativo ? totais : lerTotais(db, natureza, filtrosDoPrazo(p, filtros, hoje))))),
  ]);
  // O nome de quem aprovou ou devolveu vem do Auth, só quando alguma conta da tabela tem decisão.
  const nomes = [...prontidao.values()].some((p) => p.decidido_por) ? await lerNomesDosUsuarios() : new Map<string, string>();
  const podeAprovar = natureza === "pagar" && temPermissao(sessao.perfis, "aprovar_despesa");
  const envio =
    temPermissao(sessao.perfis, "enviar_omie") && apps.some((a) => a.envio_ligado)
      ? {
          nomeDoApp: Object.fromEntries(apps.map((a) => [a.codigo, a.nome])),
          appsLigados: apps.filter((a) => a.envio_ligado).map((a) => a.codigo),
        }
      : undefined;
  const todas: ContaDaTabela[] = linhas.map((l) => {
    const omie = estadoDaContaNoOmie(
      lerProntidao(prontidao.get(l.id)),
      envios.get(l.id),
      mudaram.has(envios.get(l.id)?.chave ?? ""),
      aprovacaoDa(prontidao.get(l.id), nomes),
    );
    const etapa = etapaDaConta({ situacao: situacaoDaLinha(l), efetivacao: l.data_efetivacao ?? "", omie }, t.efetivado);
    return {
      id: String(l.id),
      natureza,
      entrada: l.data_inclusao ?? "",
      entradaTexto: formatarData(l.data_inclusao),
      vencimento: l.data_vencimento ?? "",
      vencimentoTexto: formatarData(l.data_vencimento),
      efetivacao: l.data_efetivacao ?? "",
      efetivacaoTexto: formatarData(l.data_efetivacao),
      numero: l.numero,
      pessoa: l.fornecedor ?? "—",
      categoria: l.categoria,
      item: l.item || "—",
      valor: l.valor,
      etapa,
      prazo: prazoDoVencimento(l.data_vencimento ?? "", hoje, etapa.paga),
      omie,
    };
  });
  const contas = todas.filter((c) => passaNoFiltro(c.omie, filtros.aprovacao));
  const porEtapa = somarPorEtapa(todas);
  const contagem = Object.fromEntries(Object.entries(porEtapa).map(([e, s]) => [e, s.contas])) as Record<keyof typeof porEtapa, number>;
  const ativos = filtrosAtivos(filtros, {
    efetivada: natureza === "pagar" ? "Paga" : "Recebida",
    efetivacao: t.efetivacao,
    pessoa: t.pessoa,
    nomeDaCategoria: (slug) => opcoes.find((o) => o.slug === slug)?.nome ?? slug,
  });
  const algumFiltro = ativos.length > 0 || ativo !== "mes" || filtros.aprovacao !== null;
  const limpar = algumFiltro ? comFiltros(caminho, filtros, semFiltros(filtros), hoje) : null;

  return (
    <section aria-label="Contas do filtro" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <nav aria-label="Prazo" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-12 text-xs font-medium text-muted-foreground">Prazo</span>
            {PRAZOS.map((p, i) => (
              <ChipDaFila
                key={p}
                href={comFiltros(caminho, filtros, mudancaDoPrazo(p, filtros), hoje)}
                ativo={ativo === p}
                rotulo={rotuloDoPrazo(p, natureza)}
                contas={totaisDosPrazos[i].contas}
                valor={valorDoPrazo(p, totaisDosPrazos[i])}
              />
            ))}
          </nav>
          <nav aria-label="Etapa no Omie" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-12 text-xs font-medium text-muted-foreground">Etapa</span>
            <ChipDaFila href={comFiltros(caminho, filtros, { aprovacao: null }, hoje)} ativo={filtros.aprovacao === null} rotulo="Todas" />
            {etapasDaFila(natureza, contagem, filtros.aprovacao).map((e) => (
              <ChipDaFila
                key={e}
                href={comFiltros(caminho, filtros, { aprovacao: e }, hoje)}
                ativo={filtros.aprovacao === e}
                rotulo={ROTULO_DO_FILTRO[e]}
                contas={porEtapa[e].contas}
                valor={porEtapa[e].total}
              />
            ))}
          </nav>
        </div>
        <PainelDeFiltros
          caminho={caminho}
          filtros={filtros}
          hoje={hoje}
          ligados={filtrosLigados(filtros)}
          rotuloEfetivacao={t.efetivacao}
          rotuloEfetivada={natureza === "pagar" ? "Paga" : "Recebida"}
          rotuloPessoa={t.pessoa}
          categorias={opcoes}
        />
      </div>
      {ativos.length > 0 && (
        <ul aria-label="Filtros ligados" className="flex flex-wrap items-center gap-1.5 text-xs">
          {ativos.map((a) => (
            <li key={a.chave}>
              <Link
                href={comFiltros(caminho, filtros, a.mudanca, hoje)}
                className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 hover:bg-secondary"
                aria-label={`Tirar o filtro ${a.rotulo}`}
              >
                {a.rotulo}
                <X className="size-3" aria-hidden />
              </Link>
            </li>
          ))}
          {limpar && (
            <li>
              <Link href={limpar} className="px-1 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                Limpar tudo
              </Link>
            </li>
          )}
        </ul>
      )}
      {/* Os totais do que está na tabela: do banco, ou da etapa escolhida (somada sobre as contas que o banco devolveu). */}
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {filtros.aprovacao ? (
          <>
            {contas.length} {contas.length === 1 ? "conta" : "contas"} em &quot;{ROTULO_DO_FILTRO[filtros.aprovacao]}&quot; ·{" "}
            <b className="text-foreground">{formatarReais(porEtapa[filtros.aprovacao].total)}</b>
          </>
        ) : (
          <>
            {totais.contas} {totais.contas === 1 ? "conta" : "contas"} · em aberto{" "}
            <b className="text-foreground">{formatarReais(totais.em_aberto)}</b> · vencido{" "}
            <b className="text-foreground">{formatarReais(totais.vencido)}</b> · {t.efetivado.toLowerCase()}{" "}
            <b className="text-foreground">{formatarReais(totais.efetivado)}</b>
          </>
        )}
      </p>
      <TabelaDeContas
        contas={contas}
        natureza={natureza}
        caminho={caminho}
        filtros={filtros}
        hoje={hoje}
        categorias={opcoes}
        rotuloEfetivacao={t.efetivacao}
        rotuloPessoa={t.pessoa}
        envio={envio}
        podeAprovar={podeAprovar}
        limparFiltros={limpar}
      />
    </section>
  );
}

/** O que a tabela mostra, em uma frase: o recorte da fila ou o período do endereço. */
function periodoEmTexto(f: FiltrosDeContas, efetivacao: string): string {
  if (f.fila === "vencidas") return `As vencidas de todos os meses, até ${formatarData(f.ate)}.`;
  if (f.fila === "vencem") return `As que vencem de ${formatarData(f.de)} a ${formatarData(f.ate)}.`;
  const por = f.tipoDeData === "vencimento" ? "vencimento" : f.tipoDeData === "entrada" ? "data de entrada" : efetivacao.toLowerCase();
  return `De ${formatarData(f.de)} a ${formatarData(f.ate)}, por ${por}.`;
}

async function Conteudo({ params, searchParams }: { params: Promise<{ natureza: string }>; searchParams: Promise<Busca> }) {
  const { natureza } = await params;
  if (!ehNatureza(natureza)) notFound();
  await exigirAcesso("ver_contas");

  const hoje = hojeEmSaoPaulo();
  const filtros = lerFiltros(await searchParams, hoje);
  const t = TEXTOS[natureza];
  const props: DaPagina = { natureza, filtros, hoje };
  const busca = filtrosParaBusca(filtros, hoje);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-5 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">{t.titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {natureza === "pagar"
              ? "Do ProDoctor. A conta em aberto é aprovada aqui antes de ir ao Omie."
              : "Do ProDoctor. A conta vai ao Omie sem aprovação."}{" "}
            {periodoEmTexto(filtros, t.efetivacao)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ControleDePeriodo hoje={hoje} />
          {/* Um download comum: a rota confere o acesso e lê os mesmos filtros do endereço. */}
          <a
            href={`/contas/${natureza}/exportar${busca ? `?${busca}` : ""}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            download
          >
            <Download aria-hidden />
            Exportar
          </a>
        </div>
      </header>

      <AbasDeUnidade hoje={hoje} />

      <Suspense fallback={<Skeleton className="h-96 rounded-[20px]" />}>
        <TabelaDoFiltro {...props} />
      </Suspense>
    </div>
  );
}

export default function PaginaDeContas(props: { params: Promise<{ natureza: string }>; searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={3} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo {...props} />
    </Suspense>
  );
}
