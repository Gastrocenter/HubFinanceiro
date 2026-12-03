import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, mesDe, somarMeses, type Aba, type Busca } from "@/dominio/selecao";
import { compararValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerLinhas, type Natureza } from "@/contas/consultar-contas";
import { lerFiltros } from "@/contas/filtros";
import { linkDaConta, situacaoDaLinha } from "@/contas/visao-do-mes";
import {
  TIPOS,
  lerAgenda,
  linkDaAgenda,
  montarDias,
  navegar,
  periodoDaAgenda,
  type ContaDaAgenda,
  type DiaDaAgenda,
  type EstadoDaAgenda,
  type TipoDaAgenda,
} from "@/agenda/agenda";
import { AbasDeUnidade } from "@/components/controle-de-periodo";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";

const DIAS_DA_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const ROTULO_DO_TIPO: Record<TipoDaAgenda, string> = { tudo: "Tudo", pagar: "A pagar", receber: "A receber" };
const SITUACAO: Record<ContaDaAgenda["situacao"], Record<Natureza, string>> = {
  efetivada: { pagar: "Paga", receber: "Recebida" },
  vencida: { pagar: "Vencida", receber: "Vencida" },
  aberta: { pagar: "Em aberto", receber: "Em aberto" },
};

const diaEMes = (iso: string) => formatarData(iso).slice(0, 5);

/** As contas do período inteiro, a pagar e a receber, pelo vencimento: uma leitura por natureza. */
async function lerContasDoPeriodo(aba: Aba, de: string, ate: string, hoje: string): Promise<ContaDaAgenda[]> {
  const db = criarClienteAdmin();
  const filtros = { ...lerFiltros({}, hoje), aba, de, ate, tipoDeData: "vencimento" as const };
  const porNatureza = await Promise.all(
    (["pagar", "receber"] as const).map(async (natureza) =>
      (await lerLinhas(db, natureza, filtros)).flatMap((l): ContaDaAgenda[] =>
        l.data_vencimento
          ? [{
              id: l.id,
              natureza,
              vencimento: l.data_vencimento,
              fornecedor: l.fornecedor,
              item: l.item || l.categoria,
              valor: l.valor,
              situacao: situacaoDaLinha(l),
            }]
          : [],
      ),
    ),
  );
  return porNatureza.flat();
}

const corDoSaldo = (saldo: string) => {
  const c = compararValores(saldo, "0");
  return c > 0 ? "text-success" : c < 0 ? "text-destructive" : "text-muted-foreground";
};

function Pilula({ href, ativa, children }: { href: string; ativa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={ativa ? "page" : undefined}
      className={cn(
        "rounded-full px-4 py-1.5 text-xs font-semibold",
        ativa ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
      )}
    >
      {children}
    </Link>
  );
}

async function Grade({ estado, aba, hoje }: { estado: EstadoDaAgenda; aba: Aba; hoje: string }) {
  const periodo = periodoDaAgenda(estado.visao, estado.dia);
  const contas = await lerContasDoPeriodo(aba, periodo.de, periodo.ate, hoje);
  const dias = montarDias(contas, periodo, mesDe(estado.dia), hoje, estado.tipo);
  return estado.visao === "semana" ? <Semana dias={dias} aba={aba} hoje={hoje} /> : <Mes dias={dias} estado={estado} aba={aba} hoje={hoje} />;
}

/** Sete colunas, de segunda a domingo. Abaixo de 820px, as colunas rolam na horizontal. */
function Semana({ dias, aba, hoje }: { dias: DiaDaAgenda[]; aba: Aba; hoje: string }) {
  return (
    <div className="overflow-x-auto pb-2">
      <ol className="grid min-w-[60rem] grid-cols-7 gap-3 min-[820px]:min-w-0">
        {dias.map((d, i) => (
          <li
            key={d.data}
            aria-label={`${DIAS_DA_SEMANA[i]}, ${formatarData(d.data)}`}
            className={cn(
              "flex min-w-0 flex-col gap-2 rounded-[20px] p-3",
              d.fimDeSemana ? "bg-muted" : "bg-card",
              d.ehHoje && "ring-2 ring-primary",
            )}
          >
            <header className="flex flex-col">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                {DIAS_DA_SEMANA[i]} {d.ehHoje && <span className="text-primary">· hoje</span>}
              </span>
              <span className="font-heading text-xl font-semibold tabular-nums">{diaEMes(d.data)}</span>
              <span className={cn("text-xs tabular-nums", corDoSaldo(d.saldo))} title="A receber menos a pagar no dia">
                Saldo {formatarReais(d.saldo)}
              </span>
            </header>
            {d.contas.length === 0 ? (
              <p className="text-xs text-muted-foreground">Sem vencimentos.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {d.contas.map((c) => (
                  <li key={`${c.natureza}-${c.id}`}>
                    <Link
                      href={linkDaConta(c, c.situacao, aba, hoje)}
                      className={cn(
                        "flex flex-col gap-0.5 rounded-xl p-2 text-xs hover:opacity-90",
                        c.situacao === "vencida" ? "em-tile bg-tile-yellow" : "bg-secondary",
                        c.situacao === "efetivada" && "opacity-55",
                      )}
                    >
                      <span className={cn("font-semibold", c.natureza === "receber" ? "text-chart-5" : "text-chart-2", c.situacao === "vencida" && "text-tile-foreground")}>
                        {c.natureza === "receber" ? "Entrada" : "Saída"}
                      </span>
                      <span className="truncate font-medium" title={c.fornecedor ?? undefined}>
                        {c.fornecedor ?? "—"}
                      </span>
                      <span className="truncate text-muted-foreground" title={c.item}>
                        {c.item}
                      </span>
                      <span className="flex items-baseline justify-between gap-1">
                        <b className="tabular-nums">{formatarReais(c.valor)}</b>
                        <span>{SITUACAO[c.situacao][c.natureza]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Calendário de 7 colunas: cada dia mostra o que recebe (azul), o que paga (rosa) e a marca de atraso. */
function Mes({ dias, estado, aba, hoje }: { dias: DiaDaAgenda[]; estado: EstadoDaAgenda; aba: Aba; hoje: string }) {
  const temValor = (v: string) => compararValores(v, "0") !== 0;
  return (
    <div className="overflow-x-auto pb-2">
      <div className="min-w-[44rem] min-[820px]:min-w-0">
        <div className="grid grid-cols-7 gap-2 px-1 pb-2 text-xs font-semibold uppercase text-muted-foreground" aria-hidden>
          {DIAS_DA_SEMANA.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <ol className="grid grid-cols-7 gap-2">
          {dias.map((d) => (
            <li key={d.data}>
              <Link
                href={linkDaAgenda(estado, { visao: "semana", dia: d.data }, aba, hoje)}
                aria-label={`${formatarData(d.data)}: a receber ${formatarReais(d.aReceber)}, a pagar ${formatarReais(d.aPagar)}${d.temAtraso ? ", com atraso" : ""}. Abrir a semana.`}
                className={cn(
                  "flex h-24 flex-col gap-0.5 rounded-xl p-2 text-xs hover:bg-secondary",
                  d.fimDeSemana ? "bg-muted" : "bg-card",
                  !d.noMes && "opacity-45",
                  d.ehHoje && "ring-2 ring-primary",
                )}
              >
                <span className="flex items-center justify-between">
                  <b className="tabular-nums">{Number(d.data.slice(8))}</b>
                  {d.temAtraso && (
                    <span className="flex items-center gap-0.5 rounded-full bg-tile-yellow px-1.5 text-[0.65rem] font-semibold text-tile-foreground">
                      <AlertTriangle className="size-3" aria-hidden />
                      atraso
                    </span>
                  )}
                </span>
                {temValor(d.aReceber) && <span className="truncate font-medium text-chart-5 tabular-nums">+ {formatarReais(d.aReceber)}</span>}
                {temValor(d.aPagar) && <span className="truncate font-medium text-chart-2 tabular-nums">− {formatarReais(d.aPagar)}</span>}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_contas");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { aba } = lerSelecao(endereco, hoje);
  const estado = lerAgenda(endereco, hoje);
  const periodo = periodoDaAgenda(estado.visao, estado.dia);
  const mes = mesDe(estado.dia);
  const titulo =
    estado.visao === "semana" ? `${diaEMes(periodo.de)} a ${formatarData(periodo.ate)}` : rotuloDoMes(mes);
  const link = (mudanca: Partial<EstadoDaAgenda>) => linkDaAgenda(estado, mudanca, aba, hoje);
  const anterior = estado.visao === "semana" ? "Semana anterior" : `Mês anterior (${rotuloDoMes(somarMeses(mes, -1))})`;
  const proximo = estado.visao === "semana" ? "Próxima semana" : `Próximo mês (${rotuloDoMes(somarMeses(mes, 1))})`;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Agenda financeira</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Contas a pagar e a receber pelo vencimento, do ProDoctor. Amarelo: vencida; apagada: já paga ou recebida.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={link({ dia: navegar(estado.visao, estado.dia, -1) })} aria-label={anterior} className={buttonVariants({ variant: "outline", size: "icon" })}>
            <ChevronLeft aria-hidden />
          </Link>
          <span className="min-w-36 text-center font-heading font-semibold tabular-nums" aria-live="polite">
            {titulo}
          </span>
          <Link href={link({ dia: navegar(estado.visao, estado.dia, 1) })} aria-label={proximo} className={buttonVariants({ variant: "outline", size: "icon" })}>
            <ChevronRight aria-hidden />
          </Link>
          <Link href={link({ dia: hoje })} className={buttonVariants({ variant: "outline" })}>
            Hoje
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <AbasDeUnidade hoje={hoje} />
        <div className="flex flex-wrap gap-3">
          <nav aria-label="Tipo de conta" className="flex flex-wrap gap-1.5">
            {TIPOS.map((t) => (
              <Pilula key={t} href={link({ tipo: t })} ativa={estado.tipo === t}>
                {ROTULO_DO_TIPO[t]}
              </Pilula>
            ))}
          </nav>
          <nav aria-label="Visão" className="flex gap-1.5">
            <Pilula href={link({ visao: "semana" })} ativa={estado.visao === "semana"}>
              Semana
            </Pilula>
            <Pilula href={link({ visao: "mes" })} ativa={estado.visao === "mes"}>
              Mês
            </Pilula>
          </nav>
        </div>
      </div>

      <Suspense key={`${estado.visao}-${periodo.de}-${estado.tipo}-${aba}`} fallback={<Skeleton className="h-96 rounded-[20px]" />}>
        <Grade estado={estado} aba={aba} hoje={hoje} />
      </Suspense>
    </div>
  );
}

export default function Agenda({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={0} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
