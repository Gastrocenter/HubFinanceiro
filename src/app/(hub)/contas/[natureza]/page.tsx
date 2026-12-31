import { Suspense, cache } from "react";
import { notFound } from "next/navigation";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { exigirAcesso } from "@/lib/sessao";
import { temPermissao } from "@/dominio/permissoes";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { comFiltros, filtrosAtivos, filtrosParaBusca, lerFiltros, semFiltros, type FiltrosDeContas } from "@/contas/filtros";
import { periodoDoMes } from "@/contas/periodo";
import { resumoDasContas, resumoDoPeriodo } from "@/contas/resumo-contas";
import { linkDoResumo, situacaoAtivaNoResumo, situacaoDaLinha } from "@/contas/visao-do-mes";
import { etapaDaConta } from "@/contas/etapa";
import { prazoDoVencimento } from "@/contas/prazo";
import { etapasDaFila, somarPorEtapa } from "@/contas/fila-de-trabalho";
import { BotaoDeExportar } from "@/components/botao-de-exportar";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { hojeEmSaoPaulo, ROTULO_DA_ABA, type Busca } from "@/dominio/selecao";
import { opcoesDeForma, pedePixOuConta, SEM_FORMA } from "@/contas/forma";
import {
  consultarContas,
  lerFormas,
  lerProntidaoParaOmie,
  lerUnidadesDasContas,
  type LinhaDoResumo,
  type Natureza,
} from "@/contas/consultar-contas";
import { lerProntidao, pagaAntesDoComeco, type ProntidaoDoBanco } from "@/omie/prontidao";
import { estadoDaContaNoOmie, passaNoFiltro, ROTULO_DO_FILTRO, type AprovacaoDaConta } from "@/omie/estado-da-conta";
import { lerEnviosDasContas } from "@/omie/repositorio-do-envio";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { TabelaDeContas, type ContaDaTabela } from "./tabela-de-contas";
import { ResumoDasContas } from "./resumo-das-contas";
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
const quandoFoi = (linha: ProntidaoDoBanco) => (linha.decidido_em ? ` em ${formatarDataHora(linha.decidido_em)}` : "");

function aprovacaoDa(linha: ProntidaoDoBanco | undefined, nomes: Map<string, string>): AprovacaoDaConta | undefined {
  if (!linha?.aprovacao || !linha.chave || !linha.valor) return undefined;
  const quem = (linha.decidido_por && nomes.get(linha.decidido_por)) ?? "alguém";
  // Sem usuário: devolvida pelo próprio Hub, porque alguém a excluiu no Omie. O motivo já diz isso.
  const devolvida = linha.decidido_por ? `Devolvida por ${quem}${quandoFoi(linha)}` : `Devolvida pelo Hub${quandoFoi(linha)}`;
  return {
    chave: linha.chave,
    valor: linha.valor,
    situacao: linha.aprovacao,
    motivo: linha.motivo ?? null,
    decisao:
      linha.aprovacao === "aprovada" ? `Aprovada por ${quem}${quandoFoi(linha)}` : linha.aprovacao === "devolvida" ? devolvida : null,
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

/**
 * O resumo, a barra de filtros e a tabela (30/12/2026). Sem as abas de prazo: o período vem do controle do topo e o
 * botão "Filtros" reúne status, categoria e as demais condições. Os totais são sempre do que está na tabela.
 */
async function TabelaDoFiltro(props: DaPagina) {
  const { natureza, filtros, hoje } = props;
  const caminho = `/contas/${natureza}`;
  const t = TEXTOS[natureza];
  const { linhas, totais, resumo } = await consultar(props);
  const opcoes = opcoesDeCategoria(agrupar(resumo), filtros);

  const db = criarClienteAdmin();
  // A mesma sessão da página (cache da requisição): quem aprova e quem envia, cada um com seus botões (issue 51).
  const sessao = await exigirAcesso("ver_contas");
  const ids = linhas.map((l) => l.id);
  const podeLancar = natureza === "pagar" && temPermissao(sessao.perfis, "lancar_despesa");
  const [prontidao, envios, unidades, mudaram, apps, doHub, opcoesDoHub, formas] = await Promise.all([
    lerProntidaoParaOmie(db, ids),
    lerEnviosDasContas(db, ids),
    lerUnidadesDasContas(db, ids),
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
    db.from("omie_apps").select("codigo, nome, envio_ligado, data_de_corte").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string; envio_ligado: boolean; data_de_corte: string | null }[];
    }),
    lerContasDoHub(db, linhas.filter((l) => ehContaDoHub(l.codigo_local)).map((l) => l.id)),
    podeLancar ? lerOpcoesDaContaDoHub() : Promise.resolve(undefined),
    lerFormas(db, ids),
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
  const formaDa = (id: number) => formas.get(id) ?? SEM_FORMA;
  const daForma = filtros.formas.length === 0 ? linhas : linhas.filter((l) => filtros.formas.includes(formaDa(l.id)));
  const todas: ContaDaTabela[] = daForma.map((l) => {
    const situacao = situacaoDaLinha(l);
    const foraDoOmie = pagaAntesDoComeco(prontidao.get(l.id), { paga: situacao === "efetivada", vencimento: l.data_vencimento }, apps);
    const omie = estadoDaContaNoOmie(
      foraDoOmie ? { estado: "fora" } : lerProntidao(prontidao.get(l.id)),
      envios.get(l.id),
      mudaram.has(envios.get(l.id)?.chave ?? ""),
      aprovacaoDa(prontidao.get(l.id), nomes),
    );
    const etapa = etapaDaConta({ situacao, efetivacao: l.data_efetivacao ?? "", omie, semFavorecido: prontidao.get(l.id)?.sem_favorecido && pedePixOuConta(formaDa(l.id)) }, t.efetivado);
    const hub = doHub.get(l.id);
    const lancadaPorMim = Boolean(hub && hub.lancado_por === sessao.usuarioId);
    const mudancas = mudancasDaContaDoHub({
      lancadaPorMim: lancadaPorMim && podeLancar,
      aprovacao: prontidao.get(l.id)?.aprovacao ?? null,
      envio: envios.get(l.id)?.estado ?? null,
    });
    const unidade = unidades.get(l.id) ?? "caixa";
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
      unidade: unidade === "caixa" ? "Caixa" : ROTULO_DA_ABA[unidade],
      categoria: l.categoria,
      item: l.item || "—",
      valor: l.valor,
      efetivado: etapa.paga && /[1-9]/.test(l.efetivado) ? l.efetivado : null,
      forma: formaDa(l.id),
      etapa,
      prazo: prazoDoVencimento(l.data_vencimento ?? "", hoje, etapa.paga),
      omie,
      doHub: hub ? { conta: paraOFormulario(hub), lancadaPorMim, ...mudancas } : null,
    };
  });
  const contas = todas.filter((c) => passaNoFiltro(c.omie, filtros.aprovacao));
  const porEtapa = somarPorEtapa(todas);
  const contagem = Object.fromEntries(Object.entries(porEtapa).map(([e, s]) => [e, s.contas])) as Record<keyof typeof porEtapa, number>;
  // O resumo segue a mesma tabela: sem status nem forma escolhida vem do banco; com um deles, soma as linhas da tabela.
  const situacaoPorId = new Map(linhas.map((l) => [l.id, situacaoDaLinha(l)]));
  const resumoDoFiltro = filtros.aprovacao || filtros.formas.length > 0
    ? resumoDasContas(contas.map((c) => ({ valor: c.valor, situacao: situacaoPorId.get(Number(c.id)) ?? "aberta" })))
    : resumoDoPeriodo(totais, linhas);
  const mesInteiro =
    !filtros.fila &&
    filtros.de === periodoDoMes(filtros.mes).de &&
    filtros.ate === periodoDoMes(filtros.mes).ate;
  const situacaoAtiva = situacaoAtivaNoResumo(filtros);
  const linksDoResumo = {
    efetivado: linkDoResumo(caminho, filtros, "efetivada", hoje),
    aVencer: linkDoResumo(caminho, filtros, "aberta", hoje),
    vencido: linkDoResumo(caminho, filtros, "vencida", hoje),
  };
  // Todo filtro ativo vira etiqueta com "✕", para tirar sem abrir o painel; o botão "Filtros" mostra quantos são.
  const etiquetas = [
    ...(filtros.aprovacao
      ? [{ chave: "aprovacao", rotulo: ROTULO_DO_FILTRO[filtros.aprovacao], href: comFiltros(caminho, filtros, { aprovacao: null }, hoje) }]
      : []),
    ...(filtros.fila
      ? [
          {
            chave: "fila",
            rotulo: filtros.fila === "vencidas" ? "Vencidas (todos os meses)" : "Vencem em 7 dias",
            href: comFiltros(caminho, filtros, { fila: null }, hoje),
          },
        ]
      : []),
    ...filtrosAtivos(filtros, {
      efetivada: natureza === "pagar" ? "Paga" : "Recebida",
      efetivacao: t.efetivacao,
      pessoa: t.pessoa,
      nomeDaCategoria: (slug) => opcoes.find((o) => o.slug === slug)?.nome ?? slug,
    }).map((a) => ({ chave: a.chave, rotulo: a.rotulo, href: comFiltros(caminho, filtros, a.mudanca, hoje) })),
  ];
  const algumFiltro = etiquetas.length > 0;
  // Limpar desliga tudo o que está no botão "Filtros", mantendo a seleção comum (mês, comparação e unidade).
  const limpar = algumFiltro ? comFiltros(caminho, filtros, semFiltros(filtros), hoje) : null;
  const opcoesDoStatus = [
    { valor: "todas", rotulo: `Todos os status · ${todas.length}` },
    ...etapasDaFila(natureza, contagem, filtros.aprovacao).map((e) => ({
      valor: e as string,
      rotulo: `${ROTULO_DO_FILTRO[e]} · ${porEtapa[e].contas}`,
    })),
  ];
  return (
    <section aria-label="Contas do filtro" className="flex flex-col gap-4">
      <ResumoDasContas
        periodo={periodoEmTexto(filtros, t.efetivacao)}
        natureza={natureza}
        resumo={resumoDoFiltro}
        rotuloDoTotal={mesInteiro ? "total do mês" : "total do período"}
        rotuloDoRecorte={mesInteiro ? "no mês" : "no período"}
        links={linksDoResumo}
        situacaoAtiva={situacaoAtiva}
      />
      <TabelaDeContas
        contas={contas}
        natureza={natureza}
        caminho={caminho}
        filtros={filtros}
        hoje={hoje}
        categorias={opcoes}
        status={opcoesDoStatus}
        formas={opcoesDeForma(linhas.map((l) => formaDa(l.id)), filtros.formas)}
        etiquetas={etiquetas}
        rotuloEfetivacao={t.efetivacao}
        rotuloEfetivada={natureza === "pagar" ? "Paga" : "Recebida"}
        rotuloPessoa={t.pessoa}
        envio={envio}
        envioEmMassa={
          <Suspense fallback={null}>
            <EnvioEmMassa natureza={natureza} aba={filtros.aba} />
          </Suspense>
        }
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
    <Tela>
      <CabecalhoDaTela
        titulo={t.titulo}
        descricao={
          natureza === "pagar"
            ? "A conta em aberto é aprovada aqui antes de ir ao Omie."
            : "A conta vai ao Omie sem aprovação."
        }
      >
        <ControleDePeriodo hoje={hoje} />
        <BotaoDeExportar href={`/contas/${natureza}/exportar${busca ? `?${busca}` : ""}`} />
        <Suspense fallback={null}>
          <BotaoDeNovaConta natureza={natureza} hoje={hoje} />
        </Suspense>
      </CabecalhoDaTela>
      <Suspense fallback={<EsqueletoDeTela soConteudo />}>
        <TabelaDoFiltro {...props} />
      </Suspense>
    </Tela>
  );
}

export default function PaginaDeContas(props: { params: Promise<{ natureza: string }>; searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo {...props} />
    </Suspense>
  );
}
