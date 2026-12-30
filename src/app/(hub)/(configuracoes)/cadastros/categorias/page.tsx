import { Suspense } from "react";
import Link from "next/link";
import { Tags, TriangleAlert } from "lucide-react";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { faltaNoItem, lerNatureza, montarItens, NATUREZAS, type CategoriaDaLista, type ItemDoBanco, type LinhaDeItem, type Natureza } from "@/contas/categorias";
import { doPlanoDaClinica, opcoesDeCategoriaOmie, sugerirCategoriasOmie, type CategoriaOmieDoBanco } from "@/omie/de-para";
import { AbasDaTela } from "@/components/abas-da-tela";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Vazio } from "@/components/vazio";
import { ListaDeCategorias } from "./lista-de-categorias";
import { SugestoesDoOmie } from "./sugestoes-do-omie";
import { TabelaDeItens } from "./tabela-de-itens";

type Filtros = { natureza?: string; mostrar?: string };

const FILTROS: { valor: string; rotulo: string; passa: (l: LinhaDeItem) => boolean }[] = [
  { valor: "todos", rotulo: "Todos os itens", passa: () => true },
  { valor: "falta", rotulo: "Falta preencher, com contas", passa: (l) => l.contas > 0 && faltaNoItem(l).length > 0 },
  { valor: "sem-categoria", rotulo: "Sem categoria", passa: (l) => faltaNoItem(l).includes("categoria") },
  { valor: "sem-grupo", rotulo: "Sem grupo do DRE", passa: (l) => faltaNoItem(l).includes("grupo") },
  // Os mesmos itens das pendências abertas na Conferência: quem decide que falta é o banco.
  { valor: "sem-omie", rotulo: "Sem categoria no Omie", passa: (l) => (l.faltaNoOmie ?? []).length > 0 },
];

async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  // Editar categorias segue a permissão de cadastros: só admin e financeiro (D-11).
  await exigirAcesso("revisar_cadastros");
  const pedido = await busca;
  const natureza: Natureza = lerNatureza(pedido.natureza);

  const db = criarClienteAdmin();
  const [itens, categorias, grupos, ligacoes, lancaveis, ligacoesOmie, apps, semOmie] = await Promise.all([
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
    db.from("omie_apps").select("codigo, nome").order("codigo", { ascending: false }).then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string }[];
    }),
    lerTudo<{ id: number; item: string; app: string }>(
      (de, ate) =>
        db
          .from("pendencias")
          .select("id, item:detalhes->>item, app:detalhes->>app")
          .eq("tipo", "item_sem_categoria_do_omie")
          .eq("estado", "aberta")
          .eq("detalhes->>natureza", natureza)
          .order("id")
          .range(de, ate),
      "ler itens sem categoria do Omie",
    ),
  ]);
  const grupoDoItem = new Map(ligacoes.map((l) => [l.item, l.grupo]));
  const omieDoItem = new Map<string, Record<string, string>>();
  for (const l of ligacoesOmie) omieDoItem.set(l.item, { ...omieDoItem.get(l.item), [l.app]: l.codigo_omie });
  const opcoesOmie = opcoesDeCategoriaOmie(lancaveis);
  const todas: LinhaDeItem[] = montarItens(itens, categorias).linhas.map((l) => ({
    ...l,
    grupoDoDre: grupoDoItem.get(l.item) ?? null,
    categoriasOmie: omieDoItem.get(l.item) ?? {},
    faltaNoOmie: semOmie.filter((p) => p.item === l.item).map((p) => p.app),
  }));
  // Primeiro o que pede ação: item sem nenhuma conta não atrapalha ninguém e vai para o fim.
  todas.sort((a, b) => Number(FILTROS[1].passa(b)) - Number(FILTROS[1].passa(a)) || b.contas - a.contas || a.item.localeCompare(b.item, "pt-BR"));
  // Issue 58: cada app tem o seu plano. Sem o plano da clínica no app, não há o que ligar nele.
  const omiePorApp = apps.map((app) => {
    const doApp = opcoesOmie[app.codigo] ?? [];
    return {
      app,
      semPlano: doPlanoDaClinica(doApp).length === 0,
      sugestoes: sugerirCategoriasOmie(todas.filter((l) => !l.categoriasOmie?.[app.codigo]).map((l) => l.item), doApp),
    };
  });
  const comSugestao = omiePorApp.filter((a) => !a.semPlano && a.sugestoes.length > 0);
  const usoPorCategoria = new Map<number, number>();
  for (const l of todas) if (l.categoriaId !== null) usoPorCategoria.set(l.categoriaId, (usoPorCategoria.get(l.categoriaId) ?? 0) + 1);

  const filtro = FILTROS.find((f) => f.valor === pedido.mostrar) ?? FILTROS[0];
  const faltam = todas.filter(FILTROS[1].passa);
  const contasNoAr = faltam.reduce((s, l) => s + l.contas, 0);
  const href = (mostrar: string) => `/cadastros/categorias?${new URLSearchParams({ natureza, mostrar })}`;

  return (
    <Tela>
      <CabecalhoDaTela
        titulo="Categorias"
        descricao="Para onde vão as contas de cada item do plano financeiro do ProDoctor: a categoria no Hub, a linha do DRE e a categoria no Omie."
      >
        <ListaDeCategorias
          key={natureza}
          natureza={natureza}
          categorias={categorias.map((c) => ({ id: c.id, nome: c.nome, itens: usoPorCategoria.get(c.id) ?? 0 }))}
        />
      </CabecalhoDaTela>
      <AbasDaTela
        rotulo="Contas a pagar ou a receber"
        atual={natureza}
        abas={NATUREZAS.map((n) => ({ ...n, href: `/cadastros/categorias?natureza=${n.valor}` }))}
      >
        <div className="flex flex-col gap-4">
          {faltam.length > 0 && (
            <Alert variant="atencao">
              <TriangleAlert />
              <AlertTitle>{faltam.length === 1 ? "1 item com contas falta preencher" : `${faltam.length} itens com contas faltam preencher`}</AlertTitle>
              <AlertDescription>
                {contasNoAr === 1 ? "1 conta aparece" : `${contasNoAr.toLocaleString("pt-BR")} contas aparecem`} fora do lugar: como &quot;Sem categoria&quot; nas
                contas ou numa linha à parte do DRE.
              </AlertDescription>
              {filtro.valor !== "falta" && (
                <AlertAction>
                  <Button asChild size="sm" variant="outline">
                    <Link href={href("falta")}>Ver o que falta</Link>
                  </Button>
                </AlertAction>
              )}
            </Alert>
          )}
          {omiePorApp
            .filter((a) => a.semPlano)
            .map(({ app }) => (
              <Alert key={app.codigo} variant="atencao">
                <TriangleAlert />
                <AlertTitle>O plano de categorias ainda não está no Omie de {app.nome}</AlertTitle>
                <AlertDescription>
                  Só há as categorias que já vêm no Omie. A contabilidade importa o plano no app; depois da próxima leitura do Omie, as sugestões de
                  ligação aparecem aqui.
                </AlertDescription>
              </Alert>
            ))}
          {comSugestao.length > 0 && (
            <Alert>
              <Tags />
              <AlertTitle>O Hub achou categorias de mesmo nome no Omie</AlertTitle>
              <AlertDescription>
                <p>Confira a lista e ligue todas de uma vez.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {comSugestao.map(({ app, sugestoes }) => (
                    <SugestoesDoOmie key={app.codigo} app={app} natureza={natureza} sugestoes={sugestoes} />
                  ))}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {todas.length === 0 ? (
            <Vazio icone={Tags} titulo="Nenhum item" descricao="O plano financeiro chega do ProDoctor na próxima sincronização." />
          ) : (
            <TabelaDeItens
              key={`${natureza}-${filtro.valor}`}
              linhas={todas.filter(filtro.passa)}
              natureza={natureza}
              opcoes={categorias.map((c) => ({ id: c.id, nome: c.nome }))}
              grupos={grupos.map((g) => ({ slug: g.slug, nome: g.nome }))}
              opcoesOmie={opcoesOmie}
              apps={apps}
              filtros={
                <FiltroNoEndereco
                  rotulo="Mostrar"
                  atual={filtro.valor}
                  opcoes={FILTROS.map((f) => ({ valor: f.valor, rotulo: `${f.rotulo} (${todas.filter(f.passa).length})`, href: href(f.valor) }))}
                />
              }
            />
          )}
        </div>
      </AbasDaTela>
    </Tela>
  );
}

export default function Categorias({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
