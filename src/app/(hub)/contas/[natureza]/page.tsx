import { Suspense, cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { formatarReais } from "@/dominio/formatar-reais";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { exigirAcesso } from "@/lib/sessao";
import { temPermissao } from "@/dominio/permissoes";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { comFiltros, filtrosLigados, filtrosParaBusca, lerFiltros, type FiltrosDeContas } from "@/contas/filtros";
import { PILULAS, linkDaPilula, pilulaAtiva, situacaoDaLinha, type ChaveDaPilula } from "@/contas/visao-do-mes";
import { ChartColumn, Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Aguardando, CartoesCarregando, ColunaCarregando, ColunaDoMes, UltimasBaixas } from "./visao-do-mes";
import { hojeEmSaoPaulo, type Busca } from "@/dominio/selecao";
import { consultarContas, lerProntidaoParaOmie, type LinhaDoResumo, type Natureza } from "@/contas/consultar-contas";
import { lerProntidao, type ProntidaoDoBanco } from "@/omie/prontidao";
import {
  estadoDaContaNoOmie,
  FILTROS_DO_OMIE,
  passaNoFiltro,
  podeIrAoOmie,
  ROTULO_DO_FILTRO,
  type AprovacaoDaConta,
} from "@/omie/estado-da-conta";
import { lerEnviosDasContas } from "@/omie/repositorio-do-envio";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { PainelDeFiltros } from "./painel-de-filtros";
import { TabelaDeContas, type ContaDaTabela } from "./tabela-de-contas";

// O envio de um lote (até 100 títulos, 120 chamadas por minuto por app) roda na action desta página (issue 51).
export const maxDuration = 300;

const TEXTOS: Record<Natureza, { titulo: string; efetivado: string; efetivacao: string; pessoa: string }> = {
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

function MenuDeCategorias({ caminho, filtros, hoje, categorias, efetivado }: {
  caminho: string; filtros: FiltrosDeContas; hoje: string; categorias: Categoria[]; efetivado: string;
}) {
  const marcadas = new Set(filtros.categorias);
  // Categoria marcada sem conta no período (ou que mudou de nome): continua à vista para poder desmarcar.
  const semConta = filtros.categorias.filter((s) => !categorias.some((c) => c.slug === s));
  if (categorias.length === 0 && semConta.length === 0) return null;
  return (
    <section aria-labelledby="titulo-categorias" className="rounded-[20px] bg-card p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="titulo-categorias" className="text-sm font-semibold">Categorias</h2>
        {marcadas.size > 0 && (
          <Link href={comFiltros(caminho, filtros, { categorias: [] }, hoje)} className="text-xs text-muted-foreground underline">
            Limpar
          </Link>
        )}
      </div>
      {semConta.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
          {semConta.map((s) => (
            <li key={s}>
              <Link
                href={comFiltros(caminho, filtros, { categorias: filtros.categorias.filter((x) => x !== s) }, hoje)}
                className="rounded-full border px-2 py-0.5 text-muted-foreground hover:text-foreground"
                aria-label={`Desmarcar ${s}, sem contas neste filtro`}
              >
                {s} · sem contas ✕
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {categorias.map((c) => {
          const ligada = marcadas.has(c.slug);
          const proximas = ligada ? filtros.categorias.filter((s) => s !== c.slug) : [...filtros.categorias, c.slug];
          return (
            <li key={c.slug}>
              <details>
                <summary className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted">
                  <Link
                    href={comFiltros(caminho, filtros, { categorias: proximas }, hoje)}
                    aria-pressed={ligada}
                    className={cn("flex-1 font-medium", ligada && "text-primary underline")}
                  >
                    {c.nome}
                  </Link>
                  <span className="text-xs text-muted-foreground tabular-nums">{c.linha.contas}</span>
                </summary>
                <dl className="mt-1 mb-2 grid grid-cols-2 gap-x-4 px-2 text-xs text-muted-foreground">
                  <dt>Em aberto</dt>
                  <dd className="text-right tabular-nums">{formatarReais(c.linha.em_aberto)}</dd>
                  <dt>{efetivado}</dt>
                  <dd className="text-right tabular-nums">{formatarReais(c.linha.efetivado)}</dd>
                </dl>
                <ul className="mb-2 flex flex-col gap-0.5 border-l pl-3 ml-3 text-xs">
                  {c.itens.map((i) => (
                    <li key={i.item} className="flex justify-between gap-2">
                      <span>{i.item || "—"}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {i.contas} · {formatarReais(i.em_aberto)} / {formatarReais(i.efetivado)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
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

async function Categorias(props: DaPagina) {
  const { resumo } = await consultar(props);
  return (
    <MenuDeCategorias
      caminho={`/contas/${props.natureza}`}
      filtros={props.filtros}
      hoje={props.hoje}
      categorias={agrupar(resumo)}
      efetivado={TEXTOS[props.natureza].efetivado}
    />
  );
}

/** Pílulas de situação, filtros, os totais do filtro e a tabela: a mesma regra de antes, no layout do finora. */
async function TabelaDoFiltro(props: DaPagina) {
  const { natureza, filtros, hoje } = props;
  const caminho = `/contas/${natureza}`;
  const t = TEXTOS[natureza];
  const { linhas, totais, resumo } = await consultar(props);
  const opcoes = opcoesDeCategoria(agrupar(resumo), filtros);
  const ativa = pilulaAtiva(filtros.situacoes);
  const rotuloDaPilula: Record<ChaveDaPilula, string> = {
    todos: "Todos",
    "a-vencer": "A vencer",
    vencidos: "Vencidos",
    efetivados: natureza === "pagar" ? "Pagos" : "Recebidos",
  };

  const db = criarClienteAdmin();
  // A mesma sessão da página (cache da requisição): quem envia ao Omie envia da linha ou em lote (issue 51).
  const sessao = await exigirAcesso("ver_contas");
  const ids = linhas.map((l) => l.id);
  const [prontidao, envios, mudaram, apps] = await Promise.all([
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
  const todas: ContaDaTabela[] = linhas.map((l) => ({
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
    situacao: situacaoDaLinha(l),
    baixaPeloOmie: l.baixa_pelo_omie,
    omie: estadoDaContaNoOmie(
      lerProntidao(prontidao.get(l.id)),
      envios.get(l.id),
      mudaram.has(envios.get(l.id)?.chave ?? ""),
      aprovacaoDa(prontidao.get(l.id), nomes),
    ),
  }));
  const contas = todas.filter((c) => passaNoFiltro(c.omie, filtros.aprovacao));
  const contarNoOmie = (estado: (typeof FILTROS_DO_OMIE)[number]) => todas.filter((c) => c.omie.estado === estado).length;
  // O lote: as aprovadas (e as com erro) de um app ligado, na ordem da tabela. O envio aceita até 100 títulos por vez.
  const loteDoOmie = envio
    ? todas.filter((c) => podeIrAoOmie(c.omie) && envio.appsLigados.includes(c.omie.app)).map((c) => Number(c.id))
    : [];

  return (
    <section aria-label="Contas do filtro" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Situação" className="flex flex-wrap gap-1.5">
          {PILULAS.map((p) => (
            <Link
              key={p.chave}
              href={linkDaPilula(caminho, filtros, p.chave, hoje)}
              aria-current={ativa === p.chave ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold",
                ativa === p.chave ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
              )}
            >
              {rotuloDaPilula[p.chave]}
            </Link>
          ))}
        </nav>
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
      <nav aria-label="Estado no Omie" className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="mr-1 font-medium text-muted-foreground">Omie:</span>
        {/* Só a conta a pagar passa por aprovação: na tela de contas a receber, os dois filtros dela somem. */}
        {[null, ...FILTROS_DO_OMIE.filter((f) => natureza === "pagar" || (f !== "esperando" && f !== "devolvida"))].map((f) => (
          <Link
            key={f ?? "todas"}
            href={comFiltros(caminho, filtros, { aprovacao: f }, hoje)}
            aria-current={filtros.aprovacao === f ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 font-semibold tabular-nums",
              filtros.aprovacao === f ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
            )}
          >
            {f === null ? "Todas" : `${ROTULO_DO_FILTRO[f]} · ${contarNoOmie(f)}`}
          </Link>
        ))}
      </nav>
      {/* Os totais do filtro: "em aberto" soma todo o aberto; na pílula, "A vencer" é só o que ainda não venceu. */}
      <p className="text-sm text-muted-foreground tabular-nums">
        {totais.contas} {totais.contas === 1 ? "conta" : "contas"} · em aberto (inclui vencido){" "}
        <b className="text-foreground">{formatarReais(totais.em_aberto)}</b> · vencido{" "}
        <b className="text-foreground">{formatarReais(totais.vencido)}</b> · {t.efetivado.toLowerCase()}{" "}
        <b className="text-foreground">{formatarReais(totais.efetivado)}</b>
        {filtros.aprovacao && (
          <>
            {" "}· {contas.length} {contas.length === 1 ? "conta" : "contas"} em &quot;{ROTULO_DO_FILTRO[filtros.aprovacao]}&quot;
          </>
        )}
      </p>
      <TabelaDeContas
        contas={contas}
        caminho={caminho}
        filtros={filtros}
        hoje={hoje}
        categorias={opcoes}
        rotuloEfetivacao={t.efetivacao}
        rotuloEfetivada={natureza === "pagar" ? "Paga" : "Recebida"}
        rotuloPessoa={t.pessoa}
        envio={envio}
        loteDoOmie={loteDoOmie}
        podeAprovar={podeAprovar}
      />
    </section>
  );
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
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">{t.titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Do ProDoctor, só leitura. A tabela vai de {formatarData(filtros.de)} a {formatarData(filtros.ate)}, por{" "}
            {filtros.tipoDeData === "vencimento" ? "vencimento" : filtros.tipoDeData === "entrada" ? "data de entrada" : t.efetivacao.toLowerCase()}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ControleDePeriodo hoje={hoje} />
          {/* Os gráficos e resumos são opcionais: a tela abre só com a tabela, onde estão as operações. */}
          <Link
            href={comFiltros(`/contas/${natureza}`, filtros, { resumo: !filtros.resumo }, hoje)}
            aria-pressed={filtros.resumo}
            className={buttonVariants({ variant: filtros.resumo ? "secondary" : "outline" })}
          >
            <ChartColumn aria-hidden />
            {filtros.resumo ? "Ocultar resumo" : "Mostrar resumo"}
          </Link>
          {/* Um download comum: a rota confere o acesso e lê os mesmos filtros do endereço. */}
          <a href={`/contas/${natureza}/exportar${busca ? `?${busca}` : ""}`} className={buttonVariants({ variant: "outline" })} download>
            <Download aria-hidden />
            Exportar
          </a>
        </div>
      </header>

      <AbasDeUnidade hoje={hoje} />

      {filtros.resumo ? (
        <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <Suspense fallback={<ColunaCarregando />}>
              <ColunaDoMes {...props} />
            </Suspense>
            <Suspense fallback={<Skeleton className="h-48 rounded-[20px]" />}>
              <Categorias {...props} />
            </Suspense>
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <Suspense fallback={<CartoesCarregando />}>
              <Aguardando {...props} />
            </Suspense>
            <Suspense fallback={<CartoesCarregando />}>
              <UltimasBaixas {...props} />
            </Suspense>
            <Suspense fallback={<Skeleton className="h-96 rounded-[20px]" />}>
              <TabelaDoFiltro {...props} />
            </Suspense>
          </div>
        </div>
      ) : (
        <Suspense fallback={<Skeleton className="h-96 rounded-[20px]" />}>
          <TabelaDoFiltro {...props} />
        </Suspense>
      )}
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
