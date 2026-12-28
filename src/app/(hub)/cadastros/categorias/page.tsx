import { Suspense } from "react";
import { Tags, TriangleAlert } from "lucide-react";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { lerNatureza, montarItens, NATUREZAS, type CategoriaDaLista, type ItemDoBanco, type Natureza } from "@/contas/categorias";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Vazio } from "@/components/vazio";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ListaDeCategorias } from "./lista-de-categorias";
import { Pilulas } from "@/components/pilulas";
import { temPermissao } from "@/dominio/permissoes";
import { contemBusca, lerBusca } from "@/cadastros/busca";
import { AbasDeCadastros } from "../abas-de-cadastros";
import { TabelaDeItens } from "./tabela-de-itens";
import { doPlanoDaClinica, opcoesDeCategoriaOmie, sugerirCategoriasOmie, type CategoriaOmieDoBanco } from "@/omie/de-para";
import { SugestoesDoOmie } from "./sugestoes-do-omie";

type Filtros = { natureza?: string; q?: string };

async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  // Editar categorias segue a permissão de cadastros: só admin e financeiro (D-11).
  const sessao = await exigirAcesso("revisar_cadastros");
  const filtros = await busca;
  const natureza: Natureza = lerNatureza(filtros.natureza);
  const q = lerBusca(filtros);

  const db = criarClienteAdmin();
  const [itens, categorias, grupos, ligacoes, lancaveis, ligacoesOmie, apps] = await Promise.all([
    lerTudo<ItemDoBanco>(
      (de, ate) => db.rpc("itens_para_categorizar").eq("natureza", natureza).order("item").range(de, ate),
      "ler itens do plano",
    ),
    lerTudo<CategoriaDaLista>(
      (de, ate) =>
        db.from("categorias").select("id, natureza, nome, ordem").eq("natureza", natureza).order("ordem").order("id").range(de, ate),
      "ler categorias",
    ),
    db.from("grupos_do_dre").select("slug, nome, secao").order("ordem").then(({ data, error }) => {
      if (error) throw new Error(`ler grupos do DRE: ${error.message}`);
      return (data ?? []) as { slug: string; nome: string; secao: string }[];
    }),
    lerTudo<{ item: string; grupo: string }>(
      (de, ate) => db.from("grupo_do_item").select("item, grupo").eq("natureza", natureza).order("item").range(de, ate),
      "ler grupos dos itens",
    ),
    // O plano do Omie lido pela issue 24, só o que aceita lançamento nesta natureza (issue 25).
    lerTudo<CategoriaOmieDoBanco>(
      (de, ate) => db.from("categorias_omie_lancaveis").select("app, codigo, descricao").eq("natureza", natureza).order("app").order("codigo").range(de, ate),
      "ler categorias do Omie",
    ),
    lerTudo<{ app: string; item: string; codigo_omie: string }>(
      (de, ate) => db.from("categoria_omie_do_item").select("app, item, codigo_omie").eq("natureza", natureza).order("app").order("item").range(de, ate),
      "ler categorias do Omie dos itens",
    ),
    db.from("omie_apps").select("codigo, nome").order("codigo").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string }[];
    }),
  ]);
  const grupoDoItem = new Map(ligacoes.map((l) => [l.item, l.grupo]));
  const omieDoItem = new Map<string, Record<string, string>>();
  for (const l of ligacoesOmie) omieDoItem.set(l.item, { ...omieDoItem.get(l.item), [l.app]: l.codigo_omie });
  const opcoesOmie = opcoesDeCategoriaOmie(lancaveis);
  const montados = montarItens(itens, categorias);
  const resumo = montados.resumo;
  const todas = montados.linhas.map((l) => ({
    ...l,
    grupoDoDre: grupoDoItem.get(l.item) ?? null,
    categoriasOmie: omieDoItem.get(l.item) ?? {},
  }));
  const semGrupo = todas.filter((l) => l.grupoDoDre === null && l.contas > 0 && l.categoria !== "Transferência" && l.categoria !== "Transição de sistema");
  // Issue 58: cada app tem o seu plano. Sem o plano da clínica no app, não há o que ligar nele.
  const omiePorApp = apps.map((app) => {
    const doApp = opcoesOmie[app.codigo] ?? [];
    return {
      app,
      semPlano: doPlanoDaClinica(doApp).length === 0,
      sugestoes: sugerirCategoriasOmie(todas.filter((l) => !l.categoriasOmie[app.codigo]).map((l) => l.item), doApp),
    };
  });
  const linhas = todas.filter((l) => contemBusca(l.item, q) || contemBusca(l.categoria ?? "", q));
  const usoPorCategoria = new Map<number, number>();
  for (const l of todas) if (l.categoriaId !== null) usoPorCategoria.set(l.categoriaId, (usoPorCategoria.get(l.categoriaId) ?? 0) + 1);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Cadastros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cada item do plano financeiro do ProDoctor, sem o sufixo da unidade, cai numa categoria do Hub. É a categoria que
          aparece nas contas a pagar e a receber.
        </p>
      </header>

      <AbasDeCadastros
        atual="categorias"
        busca={q}
        acaoDaBusca="/cadastros/categorias"
        manter={{ natureza }}
        prepararOmie={temPermissao(sessao.perfis, "preparar_omie")}
      />
      <Pilulas
        rotulo="Lista de categorias"
        opcoes={NATUREZAS.map((n) => ({
          href: `/cadastros/categorias?${new URLSearchParams({ natureza: n.valor, ...(q ? { q } : {}) })}`,
          rotulo: n.rotulo,
          ativa: n.valor === natureza,
        }))}
      />

      {resumo.semCategoria > 0 && (
        <Alert variant="atencao" className="mt-4">
          <TriangleAlert />
          <AlertTitle>
            {resumo.semCategoria} {resumo.semCategoria === 1 ? "item sem categoria" : "itens sem categoria"}
          </AlertTitle>
          <AlertDescription>
            {resumo.contasSemCategoria.toLocaleString("pt-BR")} contas aparecem como &quot;Sem categoria&quot;. Os itens
            estão no topo da tabela.
          </AlertDescription>
        </Alert>
      )}

      {semGrupo.length > 0 && (
        <Alert variant="atencao">
          <TriangleAlert />
          <AlertTitle>
            {semGrupo.length} {semGrupo.length === 1 ? "item com contas sem grupo do DRE" : "itens com contas sem grupo do DRE"}
          </AlertTitle>
          <AlertDescription>
            {semGrupo.map((l) => l.item).join(", ")}. No DRE gerencial eles aparecem numa linha à parte. Use o botão
            &quot;DRE&quot; do item para escolher o grupo.
          </AlertDescription>
        </Alert>
      )}

      <ListaDeCategorias
        natureza={natureza}
        categorias={categorias.map((c) => ({ id: c.id, nome: c.nome, itens: usoPorCategoria.get(c.id) ?? 0 }))}
      />

      <h2 className="mt-8 text-base font-semibold">Itens do plano</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {q ? `${linhas.length} de ${resumo.itens} itens com "${q}".` : `${resumo.itens} itens.`} A natureza é a do código do plano: conta a receber lançada num item de despesa usa a
        categoria da despesa.
      </p>
      <p className="text-sm text-muted-foreground">
        A categoria do Omie é onde as contas do item entram no Omie. Cada app tem o seu plano e a sua ligação.
      </p>
      {omiePorApp.map(({ app, semPlano, sugestoes }) =>
        semPlano ? (
          <Alert key={app.codigo} variant="atencao">
            <TriangleAlert />
            <AlertTitle>O plano de categorias ainda não está no Omie de {app.nome}</AlertTitle>
            <AlertDescription>
              Só há as categorias que já vêm no Omie. A contabilidade importa o plano no app; depois da próxima leitura do Omie, as
              sugestões de ligação aparecem aqui.
            </AlertDescription>
          </Alert>
        ) : sugestoes.length > 0 ? (
          <div key={app.codigo}>
            <SugestoesDoOmie app={app} natureza={natureza} sugestoes={sugestoes} />
          </div>
        ) : null,
      )}
      {linhas.length === 0 ? (
        <Vazio icone={Tags} titulo="Nenhum item" descricao="O plano financeiro chega do ProDoctor na próxima sincronização." />
      ) : (
        <TabelaDeItens
          key={natureza}
          linhas={linhas}
          natureza={natureza}
          opcoes={categorias.map((c) => ({ id: c.id, nome: c.nome }))}
          grupos={grupos.map((g) => ({ slug: g.slug, nome: g.nome }))}
          opcoesOmie={opcoesOmie}
          apps={apps}
        />
      )}
    </div>
  );
}

export default function Categorias({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
