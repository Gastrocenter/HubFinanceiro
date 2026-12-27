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
import { hojeEmSaoPaulo, ROTULO_DA_ABA, type Busca } from "@/dominio/selecao";
import { consultarContas, lerProntidaoParaOmie, lerTotais, type LinhaDoResumo, type Natureza, type TotaisDeContas } from "@/contas/consultar-contas";
import { lerProntidao, type ProntidaoDoBanco } from "@/omie/prontidao";
import { estadoDaContaNoOmie, passaNoFiltro, ROTULO_DO_FILTRO, type AprovacaoDaConta } from "@/omie/estado-da-conta";
import { lerEnviosDasContas } from "@/omie/repositorio-do-envio";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { PainelDeFiltros } from "./painel-de-filtros";
import { TabelaDeContas, type ContaDaTabela } from "./tabela-de-contas";
import { EnviarEmMassa } from "../../omie/enviar-em-massa";
import { NovaConta, type OpcoesDaContaDoHub } from "./conta-do-hub";
import { ehContaDoHub, mudancasDaContaDoHub, numeroNaTela, type ContaDoHub, type TipoDeFornecedor } from "@/contas/conta-do-hub";
import type { SupabaseClient } from "@supabase/supabase-js";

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

/** As opções do formulário da conta do Hub (issue 52): itens de despesa do plano e fornecedores já usados. */
const lerOpcoesDaContaDoHub = cache(async (): Promise<OpcoesDaContaDoHub> => {
  const { data, error } = await criarClienteAdmin().rpc("opcoes_da_conta_do_hub");
  if (error) throw new Error(`opções da conta do Hub: ${error.message}`);
  return data as OpcoesDaContaDoHub;
});

type ContaDoHubNoBanco = {
  id: number;
  cliente_fornecedor: string | null;
  tipo_cliente_fornecedor: string;
  historico: string | null;
  numero_documento: string | null;
  grupo_receita_despesa: string;
  debito_valor: string;
  data_vencimento: string;
  data_inclusao: string;
  lancado_por: string | null;
};

/** Os campos das contas do Hub que estão na tabela, para editar e para saber quem lançou. São poucas. */
async function lerContasDoHub(db: SupabaseClient, ids: number[]): Promise<Map<number, ContaDoHubNoBanco>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await db
    .from("contas_pagar_receber")
    .select(
      "id, cliente_fornecedor, tipo_cliente_fornecedor, historico, numero_documento, grupo_receita_despesa, debito_valor:debito_valor::text, data_vencimento, data_inclusao, lancado_por",
    )
    .eq("empresa", "HUB")
    .in("id", ids);
  if (error) throw new Error(`contas do Hub: ${error.message}`);
  return new Map(((data ?? []) as ContaDoHubNoBanco[]).map((c) => [c.id, c]));
}

const paraOFormulario = (c: ContaDoHubNoBanco): ContaDoHub => ({
  fornecedor: c.cliente_fornecedor ?? "",
  tipo: c.tipo_cliente_fornecedor as TipoDeFornecedor,
  descricao: c.historico ?? "",
  documento: c.numero_documento ?? "",
  item: c.grupo_receita_despesa,
  valor: c.debito_valor,
  vencimento: c.data_vencimento,
  competencia: c.data_inclusao,
});

/** O botão "Nova conta" (issue 52): só em contas a pagar, para quem tem `lancar_despesa`. */
async function BotaoDeNovaConta({ natureza, hoje }: { natureza: Natureza; hoje: string }) {
  const sessao = await exigirAcesso("ver_contas");
  if (natureza !== "pagar" || !temPermissao(sessao.perfis, "lancar_despesa")) return null;
  return <NovaConta opcoes={await lerOpcoesDaContaDoHub()} hoje={hoje} />;
}

/** "Enviar todas as prontas" (issue 57), com o que ainda está na fila: para quem envia, com algum app ligado. */
async function EnvioEmMassa({ natureza, aba }: { natureza: Natureza; aba: FiltrosDeContas["aba"] }) {
  const sessao = await exigirAcesso("ver_contas");
  if (!temPermissao(sessao.perfis, "enviar_omie")) return null;
  const db = criarClienteAdmin();
  const [ligados, naFila] = await Promise.all([
    db.from("omie_apps").select("codigo", { count: "exact", head: true }).eq("envio_ligado", true),
    db
      .from("omie_fila_de_envio")
      .select("chave", { count: "exact", head: true })
      .eq("natureza", natureza)
      .in("estado", ["pendente", "executando"]),
  ]);
  if (ligados.error) throw new Error(`ler apps do Omie: ${ligados.error.message}`);
  if (naFila.error) throw new Error(`ler a fila de envio: ${naFila.error.message}`);
  if (!ligados.count) return null;
  return (
    <>
      {Boolean(naFila.count) && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {naFila.count} {naFila.count === 1 ? "título" : "títulos"} na fila de envio
        </span>
      )}
      <EnviarEmMassa natureza={natureza} aba={aba} rotuloDaUnidade={aba === "todas" ? "todas" : ROTULO_DA_ABA[aba]} />
    </>
  );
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
  const podeLancar = natureza === "pagar" && temPermissao(sessao.perfis, "lancar_despesa");
  const [prontidao, envios, mudaram, apps, totaisDosPrazos, doHub, opcoesDoHub] = await Promise.all([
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
    lerContasDoHub(db, linhas.filter((l) => ehContaDoHub(l.codigo_local)).map((l) => l.id)),
    podeLancar ? lerOpcoesDaContaDoHub() : Promise.resolve(undefined),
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
    const hub = doHub.get(l.id);
    const lancadaPorMim = Boolean(hub && hub.lancado_por === sessao.usuarioId);
    const mudancas = mudancasDaContaDoHub({
      lancadaPorMim: lancadaPorMim && podeLancar,
      aprovacao: prontidao.get(l.id)?.aprovacao ?? null,
      envio: envios.get(l.id)?.estado ?? null,
    });
    return {
      id: String(l.id),
      natureza,
      entrada: l.data_inclusao ?? "",
      entradaTexto: formatarData(l.data_inclusao),
      vencimento: l.data_vencimento ?? "",
      vencimentoTexto: formatarData(l.data_vencimento),
      efetivacao: l.data_efetivacao ?? "",
      efetivacaoTexto: formatarData(l.data_efetivacao),
      numero: numeroNaTela(l.codigo_local, l.numero),
      pessoa: l.fornecedor ?? "—",
      categoria: l.categoria,
      item: l.item || "—",
      valor: l.valor,
      etapa,
      prazo: prazoDoVencimento(l.data_vencimento ?? "", hoje, etapa.paga),
      omie,
      doHub: hub ? { conta: paraOFormulario(hub), lancadaPorMim, ...mudancas } : null,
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
  // O que está ligado fica à vista ao lado do botão: o prazo da fila e a etapa (que agora moram no painel) e os filtros dele.
  const lembretes = [
    ...(filtros.fila
      ? [{ chave: "fila", rotulo: rotuloDoPrazo(filtros.fila, natureza), href: comFiltros(caminho, filtros, mudancaDoPrazo("mes", filtros), hoje) }]
      : []),
    ...(filtros.aprovacao
      ? [{ chave: "aprovacao", rotulo: ROTULO_DO_FILTRO[filtros.aprovacao], href: comFiltros(caminho, filtros, { aprovacao: null }, hoje) }]
      : []),
    ...ativos.map((a) => ({ chave: a.chave, rotulo: a.rotulo, href: comFiltros(caminho, filtros, a.mudanca, hoje) })),
  ];

  return (
    <section aria-label="Contas do filtro" className="flex flex-col gap-3">
      {/* Prazo e etapa moram no painel de filtros (22/12/2026): a tela abre só com o botão e os filtros ligados. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <PainelDeFiltros
          caminho={caminho}
          filtros={filtros}
          hoje={hoje}
          ligados={filtrosLigados(filtros) + (filtros.fila ? 1 : 0) + (filtros.aprovacao ? 1 : 0)}
          rotuloEfetivacao={t.efetivacao}
          rotuloEfetivada={natureza === "pagar" ? "Paga" : "Recebida"}
          rotuloPessoa={t.pessoa}
          categorias={opcoes}
          atalhos={
            <>
              <nav aria-label="Prazo" className="flex flex-col gap-2">
                <span className="text-sm font-medium">Prazo</span>
                <div className="flex flex-wrap gap-1.5">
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
                </div>
              </nav>
              <nav aria-label="Etapa no Omie" className="flex flex-col gap-2">
                <span className="text-sm font-medium">Etapa</span>
                <div className="flex flex-wrap gap-1.5">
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
                </div>
              </nav>
            </>
          }
        />
        {lembretes.length > 0 && (
          <ul aria-label="Filtros ligados" className="flex flex-wrap items-center gap-1.5 text-xs">
            {lembretes.map((a) => (
              <li key={a.chave}>
                <Link
                  href={a.href}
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
      </div>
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
        opcoesDoHub={opcoesDoHub}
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
      {/* O título à esquerda; ações e o mês à direita, como no finora (26/12/2026). A unidade fica na barra do topo.
          Contas não compara meses: o "comparar com" fica fora. */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">{t.titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {natureza === "pagar"
              ? "Do ProDoctor e lançadas no Hub. A conta em aberto é aprovada aqui antes de ir ao Omie."
              : "Do ProDoctor. A conta vai ao Omie sem aprovação."}{" "}
            {periodoEmTexto(filtros, t.efetivacao)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Suspense fallback={null}>
            <EnvioEmMassa natureza={natureza} aba={filtros.aba} />
          </Suspense>
          <Suspense fallback={null}>
            <BotaoDeNovaConta natureza={natureza} hoje={hoje} />
          </Suspense>
          {/* Um download comum: a rota confere o acesso e lê os mesmos filtros do endereço. */}
          <a
            href={`/contas/${natureza}/exportar${busca ? `?${busca}` : ""}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            download
          >
            <Download aria-hidden />
            Exportar
          </a>
          <ControleDePeriodo hoje={hoje} />
        </div>
      </header>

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
