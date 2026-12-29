import { Suspense } from "react";
import Link from "next/link";
import { Landmark, Link2, Wallet, ArrowLeftRight, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { contasDoMesmoValor, sugerirPares, type LinhaDoExtrato } from "@/conciliacao/sugerir-par";
import { resumirConciliacao } from "@/conciliacao/resumo";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, primeiro, ROTULO_DA_ABA, type Busca } from "@/dominio/selecao";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Vazio } from "@/components/vazio";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { rotuloDoApp } from "@/omie/aprovacao";
import { lerCandidatas, lerContasConciliadas, lerContasCorrentes, lerLinhasDoExtrato, lerSaldoDoExtrato, type Candidata, type ContaCorrente } from "./dados";
import { AceitarSugestoes, ListaDePendentes, SeletorDeConta, TabelaDeResolvidas, type ContaNaTela, type LinhaPendente, type LinhaResolvida } from "./linhas";

const ABAS = [
  { valor: "pendentes", rotulo: "Pendentes" },
  { valor: "conciliadas", rotulo: "Conciliados" },
  { valor: "ignoradas", rotulo: "Ignorados" },
] as const;
type AbaDaConciliacao = (typeof ABAS)[number]["valor"];

/** Dias a mais em cada ponta do mês para achar a conta de um pagamento que caiu perto da virada. */
const FOLGA = 5;

const somarDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** "2026-11" → "2026-11-30": o dia 0 do mês seguinte é o último deste. */
const ultimoDia = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);

function contaNaTela(c: Candidata): ContaNaTela {
  return {
    id: c.id,
    nome: c.nome,
    numero: c.numero,
    descricao: c.descricao,
    dataTexto: formatarData(c.data),
    valorTexto: formatarReais(c.valor.replace("-", "")),
    situacao: c.efetivada ? (c.natureza === "pagar" ? "Paga" : "Recebida") : "Vence",
  };
}

function link(atual: URLSearchParams, mudanca: Record<string, string>) {
  const q = new URLSearchParams(atual);
  for (const [k, v] of Object.entries(mudanca)) q.set(k, v);
  return `/conciliacao?${q}`;
}

/** O cartão do topo, como o `.kpi` do finora: ícone e título, valor grande, uma linha de apoio. */
function Numero({ titulo, valor, apoio, cor, icone: Icone }: { titulo: string; valor: string; apoio: string; cor: string; icone: LucideIcon }) {
  return (
    <div className={cn("min-w-0 rounded-[1.25rem] px-[1.125rem] py-4", cor)}>
      <p className="flex items-center gap-2 font-heading text-base font-medium">
        <Icone className="size-[18px] shrink-0" aria-hidden />
        <span className="truncate">{titulo}</span>
      </p>
      <p className="mt-2 mb-0.5 font-heading text-[1.75rem] font-semibold whitespace-nowrap tabular-nums">{valor}</p>
      <small className="block text-xs opacity-70">{apoio}</small>
    </div>
  );
}

/** O vazio da lista, tracejado como o `.none` do finora. */
function SemLinhas({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-[18px] border-[1.5px] border-dashed border-foreground/40 p-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_contas");
  const podeConciliar = temPermissao(sessao.perfis, "conciliar");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const atual = new URLSearchParams();
  for (const k of ["mes", "aba", "conta", "ver"]) {
    const v = primeiro(endereco, k);
    if (v) atual.set(k, v);
  }
  const db = criarClienteAdmin();
  // Na aba de uma unidade, só os bancos dela; em Todas, os das duas, com a unidade no nome.
  const contas = (await lerContasCorrentes(db)).filter((c) => aba === "todas" || c.unidades.includes(aba));
  const pedida = primeiro(endereco, "conta");
  const conta = contas.find((c) => c.chave === pedida) ?? contas[0];
  const ver = (ABAS.find((a) => a.valor === primeiro(endereco, "ver"))?.valor ?? "pendentes") as AbaDaConciliacao;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[1.75rem] font-medium md:text-[2.125rem]">Conciliação bancária</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Compare o extrato do banco, lido do Omie, com as contas do Hub</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {conta && (
            <SeletorDeConta
              atual={conta.chave}
              contas={contas.map((c) => ({ chave: c.chave, rotulo: aba === "todas" ? `${c.descricao} · ${rotuloDoApp(c.app)}` : c.descricao, href: link(atual, { conta: c.chave, ver: "pendentes" }) }))}
            />
          )}
          <ControleDePeriodo hoje={hoje} />
        </div>
      </header>

      {contas.length === 0 ? (
        <Vazio icone={Landmark} titulo={aba === "todas" ? "Nenhuma conta corrente do Omie" : `Nenhuma conta corrente do Omie em ${ROTULO_DA_ABA[aba]}`} descricao="As contas correntes chegam com a leitura do Omie. Confira a sincronização em Conferência." />
      ) : (
        <>
          <Suspense key={`${conta.chave}-${mes}-${ver}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} />}>
            <DaConta conta={conta} mes={mes} ver={ver} atual={atual} podeConciliar={podeConciliar} />
          </Suspense>
        </>
      )}
    </div>
  );
}

async function DaConta({
  conta,
  mes,
  ver,
  atual,
  podeConciliar,
}: {
  conta: ContaCorrente;
  mes: string;
  ver: AbaDaConciliacao;
  atual: URLSearchParams;
  podeConciliar: boolean;
}) {
  const db = criarClienteAdmin();
  const de = `${mes}-01`;
  const ate = ultimoDia(mes);
  const [linhas, saldo] = await Promise.all([lerLinhasDoExtrato(db, conta.app, conta.codigo, de, ate), lerSaldoDoExtrato(db, conta.app, conta.codigo)]);

  const r = resumirConciliacao(linhas);
  const pendentes = linhas.filter((l) => l.estado === "pendente");
  const resolvidas = linhas.filter((l) => l.estado === (ver === "ignoradas" ? "ignorada" : "conciliada"));

  const contagem: Record<AbaDaConciliacao, number> = { pendentes: r.pendentes, conciliadas: r.conciliadas, ignoradas: r.ignoradas };
  const base = (l: (typeof linhas)[number]) => ({
    id: l.id,
    dataTexto: formatarData(l.data),
    historico: l.historico,
    documento: l.documento,
    valorTexto: formatarReais(l.valor.replace("-", "")),
    entrada: !l.valor.startsWith("-"),
  });

  let lista: React.ReactNode;
  let aceitar: { linha: string; conta: string }[] = [];
  if (ver === "pendentes") {
    const candidatas = await lerCandidatas(db, conta.app, conta.codigo, somarDias(de, -FOLGA), somarDias(ate, FOLGA));
    const porId = new Map(candidatas.map((c) => [c.id, c]));
    const extrato: LinhaDoExtrato[] = pendentes.map((l) => ({ id: l.id, data: l.data, valor: l.valor, historico: l.historico }));
    const sugestoes = sugerirPares(extrato, candidatas, { janelaDeDias: FOLGA });
    const itens: LinhaPendente[] = pendentes.map((l, i) => {
      const s = sugestoes.get(l.id);
      const c = s ? porId.get(s.contaId) : undefined;
      const dias = s?.diasDeDiferenca ?? 0;
      return {
        ...base(l),
        sugestao:
          s && c
            ? {
                ...contaNaTela(c),
                confianca: s.confianca,
                motivo: [s.nomeBate ? "nome no histórico do banco" : "mesmo valor", dias === 0 ? "mesma data" : dias === 1 ? "1 dia de diferença" : `${dias} dias de diferença`].join(", "),
              }
            : null,
        alternativas: contasDoMesmoValor(extrato[i], candidatas).map(contaNaTela),
      };
    });
    aceitar = [...sugestoes.values()].filter((s) => s.confianca === "alta").map((s) => ({ linha: s.linhaId, conta: s.contaId }));
    lista =
      linhas.length === 0 ? (
        <SemLinhas>
          {saldo
            ? `Sem movimentos em ${rotuloDoMes(mes)}. O último extrato lido desta conta vai até ${formatarData(saldo.ate)}.`
            : "Nenhum extrato ainda. Ele chega quando a integração bancária do Omie estiver ligada nesta conta; aí cada linha aparece aqui com a sugestão de conta do Hub."}
        </SemLinhas>
      ) : itens.length === 0 ? (
        <SemLinhas>Tudo conciliado nesta conta no mês.</SemLinhas>
      ) : (
        <ListaDePendentes linhas={itens} podeConciliar={podeConciliar} />
      );
  } else {
    const [pares, nomes] = await Promise.all([
      lerContasConciliadas(db, resolvidas.map((l) => l.contaId).filter((x): x is string => x !== null)),
      lerNomesDosUsuarios(),
    ]);
    const itens: LinhaResolvida[] = resolvidas.map((l) => {
      const p = l.contaId ? pares.get(l.contaId) : undefined;
      return {
        ...base(l),
        par: p ? { id: l.contaId!, nome: p.nome, numero: p.numero, descricao: p.descricao, dataTexto: "", valorTexto: base(l).valorTexto, situacao: "" } : null,
        motivo: l.motivo,
        quem: (l.por && nomes.get(l.por)) ?? "alguém",
        quando: l.em ? formatarDataHora(l.em) : "—",
        noOmie: l.noOmie,
      };
    });
    lista = <TabelaDeResolvidas linhas={itens} podeConciliar={podeConciliar} />;
  }

  return (
    <>
      <section aria-label="Resumo do mês" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero
          icone={Landmark}
          cor="em-tile bg-tile-pink"
          titulo="Saldo no extrato"
          valor={saldo?.saldoAtual != null ? formatarReais(saldo.saldoAtual) : "—"}
          apoio={saldo ? `Até ${formatarData(saldo.ate)}, conforme o Omie` : "Sem extrato lido"}
        />
        <Numero icone={Wallet} cor="em-tile bg-tile-olive" titulo="Conciliado" valor={formatarCentavos(r.conciliadoCentavos)} apoio={`${r.conciliadas} de ${r.linhas} linhas do extrato`} />
        <Numero
          icone={ArrowLeftRight}
          cor="em-tile bg-tile-yellow"
          titulo="Falta conciliar"
          valor={formatarCentavos(r.pendenteCentavos)}
          apoio={r.pendentes === 0 ? "Nada pendente" : "Resolva as pendências"}
        />
        <Numero
          icone={Link2}
          cor="bg-sidebar text-sidebar-foreground"
          titulo="Conciliado"
          valor={`${r.percentual ?? 100}%`}
          apoio={`${r.pendentes} ${r.pendentes === 1 ? "pendência" : "pendências"} nesta conta`}
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <nav aria-label="Situação das linhas" className="flex flex-wrap gap-1.5">
          {ABAS.map((a) => (
            <Link
              key={a.valor}
              href={link(atual, { conta: conta.chave, ver: a.valor })}
              aria-current={a.valor === ver ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-1 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                a.valor === ver ? "bg-primary text-primary-foreground" : "bg-card hover:bg-border",
              )}
            >
              {a.rotulo} ({contagem[a.valor]})
            </Link>
          ))}
        </nav>
        {podeConciliar && <AceitarSugestoes pares={ver === "pendentes" ? aceitar : []} />}
      </div>

      {lista}
    </>
  );
}

export default function Conciliacao({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
