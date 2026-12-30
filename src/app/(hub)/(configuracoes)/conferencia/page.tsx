import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, CircleCheck, TriangleAlert } from "lucide-react";
import { classificarPendencia } from "@/conferencia/classificar-pendencia";
import { lerSincronizacoes } from "@/conferencia/ler-sincronizacoes";
import { nomeDaEmpresa } from "@/conferencia/nome-da-empresa";
import { montarTarefas, type Tarefa } from "@/conferencia/tarefas";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { primeiro, type Busca } from "@/dominio/selecao";
import { lerTudo } from "@/lib/ler-tudo";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AbasDaTela } from "@/components/abas-da-tela";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Vazio } from "@/components/vazio";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { RegistrosDaTarefa, RegistrosResolvidos, type Registro } from "./registros";
import { Sincronizacao, tipoDaExportacao, type Integridade } from "./sincronizacao";

type Banco = ReturnType<typeof criarClienteAdmin>;
type Pendencia = {
  id: number;
  tipo: string;
  empresa: string;
  referencia: string;
  descricao: string;
  detalhes: Record<string, unknown>;
  criado_em: string;
  resolvido_em: string | null;
  justificativa: string | null;
};

const RESOLVIDAS_MOSTRADAS = 200;
const CAMPOS = "id, tipo, empresa, referencia, descricao, detalhes, criado_em, resolvido_em, justificativa";

const ABAS = [
  { valor: "abertas", rotulo: "Para resolver", href: "/conferencia" },
  { valor: "resolvidas", rotulo: "Resolvidas", href: "/conferencia?estado=resolvida" },
  { valor: "sincronizacao", rotulo: "Sincronização", href: "/conferencia?ver=sincronizacao" },
];

const semValor = (v: string | null) => v === null || /^0(\.0+)?$/.test(v);
const juntar = (partes: (string | null | false)[]) => partes.filter(Boolean).join(" · ").replaceAll("R$ ", "R$\u00a0");

/**
 * O que ajuda a reconhecer cada registro, por `empresa|referencia`: "Receitas Endoscopia · vence 18/12/2026 · R$ 58,00".
 * Só para os tipos cuja referência é uma conta ou um procedimento; nada de paciente (ADR-0005).
 */
async function lerDetalhes(db: Banco, tipo: string): Promise<Map<string, string>> {
  if (tipo === "procedimento_sumiu") {
    type Linha = { empresa: string; codigo_local: string; conta: string; linha: string; data: string | null; descricao_procedimento: string | null; nome_convenio_origem: string | null; valor: string | null };
    const linhas = await lerTudo<Linha>(
      (de, ate) =>
        db
          .from("recebiveis")
          .select("empresa, codigo_local, conta, linha, data, descricao_procedimento, nome_convenio_origem, valor:valor_total::text")
          .eq("visto_na_ultima_sync", false)
          .order("id")
          .range(de, ate),
      "ler procedimentos que saíram do ProDoctor",
    );
    return new Map(
      linhas.map((l) => [
        `${l.empresa}|${l.codigo_local}:${l.conta}:${l.linha}`,
        juntar([l.descricao_procedimento, l.nome_convenio_origem, l.data && formatarData(l.data), l.valor && formatarReais(l.valor)]),
      ]),
    );
  }
  if (tipo !== "conta_sumiu" && tipo !== "repasse_lancado_a_mao") return new Map();
  type Linha = { empresa: string; codigo_local: string; numero: string; item_do_plano: string | null; data_vencimento: string | null; credito: string | null; debito: string | null };
  const linhas = await lerTudo<Linha>((de, ate) => {
    const contas = db.from("contas_pagar_receber").select("empresa, codigo_local, numero, item_do_plano, data_vencimento, credito:credito_valor::text, debito:debito_valor::text");
    const doTipo = tipo === "conta_sumiu" ? contas.eq("visto_na_ultima_sync", false) : contas.ilike("item_do_plano", "%repasse%");
    return doTipo.order("id").range(de, ate);
  }, "ler contas das pendências");
  return new Map(
    linhas.map((l) => {
      const valor = semValor(l.credito) ? l.debito : l.credito;
      const chave = tipo === "conta_sumiu" ? `${l.codigo_local}:${l.numero}` : `PD-${l.empresa}-${l.codigo_local}-${l.numero}`;
      return [`${l.empresa}|${chave}`, juntar([l.item_do_plano, l.data_vencimento && `vence ${formatarData(l.data_vencimento)}`, valor && formatarReais(valor)])];
    }),
  );
}

const lerAbertas = (db: Banco) =>
  lerTudo<Pendencia>(
    (de, ate) => db.from("pendencias").select(CAMPOS).eq("estado", "aberta").order("criado_em", { ascending: false }).order("id").range(de, ate),
    "ler pendências abertas",
  );

/** Uma tarefa na lista: a linha inteira leva ao trabalho, na outra tela ou nos registros daqui. */
function LinhaDaTarefa({ t }: { t: Tarefa }) {
  const href = t.fazer.como === "abrir" ? t.fazer.href : `/conferencia?tipo=${encodeURIComponent(t.tipo)}`;
  return (
    <div role="listitem">
      <Item asChild variant="muted" className="rounded-[20px] bg-card px-4 py-3 [a]:hover:bg-secondary">
        <Link href={href}>
          <ItemMedia className="w-14 justify-end self-center font-heading text-2xl font-medium tabular-nums">{t.quantas}</ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base">{t.titulo}</ItemTitle>
            <ItemDescription className="line-clamp-none">{t.porque}</ItemDescription>
          </ItemContent>
          <ItemActions className="text-sm font-medium max-sm:w-full max-sm:pl-[4.125rem]">
            {t.fazer.como === "abrir" ? t.fazer.rotulo : "Conferir"}
            <ChevronRight className="size-4" aria-hidden />
          </ItemActions>
        </Link>
      </Item>
    </div>
  );
}

function Tarefas({ tarefas }: { tarefas: Tarefa[] }) {
  if (tarefas.length === 0) return <Vazio icone={CircleCheck} titulo="Nada para resolver" descricao="Quando o Hub achar uma diferença com o ProDoctor ou o Omie, ela aparece aqui." />;
  const grupos = [
    { titulo: "Falta uma informação", descricao: "Complete o cadastro e a pendência fecha sozinha.", itens: tarefas.filter((t) => t.fazer.como === "abrir") },
    { titulo: "Alguém precisa conferir", descricao: "Veja os registros e confirme que está certo.", itens: tarefas.filter((t) => t.fazer.como === "conferir") },
  ].filter((g) => g.itens.length > 0);
  return (
    <div className="flex flex-col gap-8">
      {grupos.map((g) => (
        <section key={g.titulo} aria-label={g.titulo} className="flex flex-col gap-3">
          <div>
            <h2 className="font-heading text-lg font-medium">{g.titulo}</h2>
            <p className="text-sm text-muted-foreground">{g.descricao}</p>
          </div>
          <ItemGroup className="gap-2">
            {g.itens.map((t) => (
              <LinhaDaTarefa key={t.tipo} t={t} />
            ))}
          </ItemGroup>
        </section>
      ))}
    </div>
  );
}

/** Os registros de uma tarefa, em tela própria: a lista ocupa a largura toda e o voltar leva às tarefas. */
async function DaTarefa({ tipo, podeConferir }: { tipo: string; podeConferir: boolean }) {
  const db = criarClienteAdmin();
  const [abertas, detalhes] = await Promise.all([lerAbertas(db), lerDetalhes(db, tipo)]);
  const pendencias = abertas.filter((p) => p.tipo === tipo);
  const tarefa = montarTarefas(pendencias)[0];
  const voltar = { href: "/conferencia", rotulo: "Todas as pendências" };
  if (!tarefa) {
    return (
      <Tela>
        <CabecalhoDaTela titulo="Conferência" voltar={voltar} />
        <Vazio icone={CircleCheck} titulo="Tudo conferido" descricao="Não sobrou nenhuma pendência deste tipo.">
          <Button asChild variant="outline">
            <Link href="/conferencia">Ver as outras pendências</Link>
          </Button>
        </Vazio>
      </Tela>
    );
  }
  const conferir = podeConferir && tarefa.fazer.como === "conferir" ? tarefa.fazer : null;
  const registros: Registro[] = pendencias.map((p) => {
    const { origem } = classificarPendencia(p);
    return {
      id: p.id,
      texto: origem.texto,
      link: origem.link,
      detalhe: detalhes.get(`${p.empresa}|${p.referencia}`) ?? null,
      data: p.criado_em,
      dataTexto: formatarData(p.criado_em.slice(0, 10)),
      conferir,
    };
  });
  return (
    <Tela>
      <CabecalhoDaTela titulo={`${tarefa.quantas} ${tarefa.titulo}`} descricao={tarefa.porque} voltar={voltar} />
      <RegistrosDaTarefa registros={registros} titulo={tarefa.titulo} conferir={conferir} />
    </Tela>
  );
}

async function Resolvidas() {
  const { data, error } = await criarClienteAdmin()
    .from("pendencias")
    .select(CAMPOS)
    .eq("estado", "resolvida")
    .order("resolvido_em", { ascending: false })
    .order("id", { ascending: false })
    .limit(RESOLVIDAS_MOSTRADAS);
  if (error) throw new Error(error.message);
  const pendencias = (data ?? []) as Pendencia[];
  if (pendencias.length === 0) return <Vazio titulo="Nenhuma pendência resolvida" descricao="As que você conferir, e as que fecharem sozinhas, ficam aqui." />;
  return (
    <div className="flex flex-col gap-3">
      {pendencias.length === RESOLVIDAS_MOSTRADAS && <p className="text-sm text-muted-foreground">As {RESOLVIDAS_MOSTRADAS} mais recentes.</p>}
      <RegistrosResolvidos
        registros={pendencias.map((p) => {
          const { origem } = classificarPendencia(p);
          return {
            id: p.id,
            texto: origem.texto,
            link: origem.link,
            detalhe: p.descricao,
            data: p.resolvido_em ?? "",
            dataTexto: formatarDataHora(p.resolvido_em),
            conferir: null,
            desfecho: p.justificativa ?? "Fechou sozinha, quando o dado foi corrigido",
          };
        })}
      />
    </div>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_conferencia");
  const endereco = await busca;
  const tipo = primeiro(endereco, "tipo");
  if (tipo) return <DaTarefa tipo={tipo} podeConferir={temPermissao(sessao.perfis, "resolver_pendencia")} />;

  const aba = primeiro(endereco, "ver") === "sincronizacao" ? "sincronizacao" : primeiro(endereco, "estado") === "resolvida" ? "resolvidas" : "abertas";
  const db = criarClienteAdmin();
  const [status, integridade, abertas] = await Promise.all([
    lerSincronizacoes(db, new Date()),
    db.rpc("integridade_das_exportacoes").then(({ data, error }) => {
      if (error) throw new Error(error.message);
      return (data ?? []) as Integridade[];
    }),
    aba === "abertas" ? lerAbertas(db) : [],
  ]);
  const paradas = status.filter((s) => s.parado);
  const diferentes = integridade.filter((i) => !i.bate);

  return (
    <Tela>
      <CabecalhoDaTela titulo="Conferência" descricao="O que o Hub não conseguiu acertar sozinho entre o ProDoctor, o Omie e os cadastros" />
      {aba !== "sincronizacao" && paradas.length + diferentes.length > 0 && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertTitle>Os números do Hub podem estar desatualizados</AlertTitle>
          <AlertDescription>
            {paradas.length > 0 && <p>Sem atualizar há mais de um dia: {paradas.map((s) => `${s.nome} (${nomeDaEmpresa(s.empresa)})`).join(", ")}.</p>}
            {diferentes.length > 0 && <p>Diferente do ProDoctor: {diferentes.map((i) => `${tipoDaExportacao(i.rota)} de ${rotuloDoMes(i.mes)}`).join(", ")}.</p>}
            <Link href="/conferencia?ver=sincronizacao">Ver a sincronização</Link>
          </AlertDescription>
        </Alert>
      )}
      <AbasDaTela rotulo="Conferência" atual={aba} abas={ABAS}>
        {aba === "abertas" ? <Tarefas tarefas={montarTarefas(abertas)} /> : aba === "resolvidas" ? <Resolvidas /> : <Sincronizacao status={status} integridade={integridade} />}
      </AbasDaTela>
    </Tela>
  );
}

export default function Conferencia({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
