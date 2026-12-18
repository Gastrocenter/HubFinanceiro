import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2 } from "lucide-react";
import { cn } from "cn";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { variacao } from "@/dominio/variacao";
import { somarValores } from "@/dominio/valor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerPrimeiras, lerTotais, type LinhaDeConta, type Natureza } from "@/contas/consultar-contas";
import type { FiltrosDeContas, SituacaoDoFiltro } from "@/contas/filtros";
import { filtroDoBloco, linkDaConta, linkDoBloco, situacaoDaLinha, vencidosPorMes } from "@/contas/visao-do-mes";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Rosca } from "@/components/rosca";
import { Skeleton } from "@/components/ui/skeleton";
import { lerContasEmAberto, mesCorrente } from "../../dashboard/dados";

type Textos = { efetivado: string; aguardando: string };
export const TEXTOS_DA_VISAO: Record<Natureza, Textos> = {
  pagar: { efetivado: "Pago", aguardando: "Aguardando pagamento" },
  receber: { efetivado: "Recebido", aguardando: "Aguardando recebimento" },
};

const contas = (n: number) => `${n} ${n === 1 ? "conta" : "contas"}`;

/**
 * A coluna da esquerda (issue 30): a rosca do mês pelo vencimento e os três blocos. Cada número é o total de um filtro
 * da tela (`filtroDoBloco`) e abre esse filtro. O vencido de todos os meses vem do mesmo quadro do painel, mês a mês.
 */
export async function ColunaDoMes({ natureza, filtros, hoje }: { natureza: Natureza; filtros: FiltrosDeContas; hoje: string }) {
  const caminho = `/contas/${natureza}`;
  const t = TEXTOS_DA_VISAO[natureza];
  const db = criarClienteAdmin();
  const bloco = (s: SituacaoDoFiltro, mes = filtros.mes) => filtroDoBloco(filtros, [s], mes);
  const [efetivado, aVencer, vencido, comparado, emAberto] = await Promise.all([
    lerTotais(db, natureza, bloco("efetivada")),
    lerTotais(db, natureza, bloco("aberta")),
    lerTotais(db, natureza, bloco("vencida")),
    lerTotais(db, natureza, bloco("efetivada", filtros.comparar)),
    lerContasEmAberto(filtros.aba, hoje, hoje),
  ]);
  const vencidos = vencidosPorMes(emAberto, natureza, hoje);
  const vencidoGeral = somarValores(vencidos.map((v) => v.total));
  const contasVencidas = vencidos.reduce((s, v) => s + v.contas, 0);
  const totalDoMes = somarValores([efetivado.efetivado, aVencer.em_aberto, vencido.vencido]);
  const link = (s: SituacaoDoFiltro, mes = filtros.mes) => linkDoBloco(caminho, bloco(s, mes), hoje);

  return (
    <div className="flex flex-col gap-4">
      <Rosca
        titulo={`Contas de ${rotuloDoMes(filtros.mes)} pelo vencimento`}
        centro={formatarReais(totalDoMes)}
        legenda="total do mês"
        fatias={[
          { rotulo: t.efetivado, valor: efetivado.efetivado, cor: "var(--chart-2)", href: link("efetivada") },
          { rotulo: "A vencer", valor: aVencer.em_aberto, cor: "var(--chart-5)", href: link("aberta") },
          { rotulo: "Vencido", valor: vencido.vencido, cor: "var(--chart-3)", href: link("vencida") },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <BlocoDoMes
          fundo="rosa"
          titulo={t.efetivado}
          Icone={CheckCircle2}
          valor={formatarReais(efetivado.efetivado)}
          href={link("efetivada")}
          variacao={
            <LinhaDeVariacao
              v={variacao(
                arredondarParaCentavos(efetivado.efetivado),
                comparado.contas === 0 ? null : arredondarParaCentavos(comparado.efetivado),
              )}
              contra={rotuloDoMes(filtros.comparar)}
              aviso={avisoDoMes(filtros.mes, mesCorrente())}
              polaridade={natureza === "pagar" ? "negativa" : "positiva"}
            />
          }
        >
          {contas(efetivado.contas)} com vencimento em {rotuloDoMes(filtros.mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="A vencer" Icone={CalendarClock} valor={formatarReais(aVencer.em_aberto)} href={link("aberta")}>
          {contas(aVencer.contas)} em aberto no mês
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Vencido (todos os meses)" Icone={AlertTriangle} valor={formatarReais(vencidoGeral)}>
          {contasVencidas === 0 ? (
            "Nenhuma conta vencida."
          ) : (
            <>
              <p>{contas(contasVencidas)} em atraso. A tabela mostra um mês por vez:</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {vencidos.map((v) => (
                  <li key={v.mes}>
                    <Link href={link("vencida", v.mes)} className="flex justify-between gap-2 underline-offset-2 hover:underline">
                      <span>
                        {rotuloDoMes(v.mes)} · {contas(v.contas)}
                      </span>
                      <span>{formatarReais(v.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </BlocoDoMes>
      </div>
    </div>
  );
}

const ETIQUETA: Record<SituacaoDoFiltro, string> = {
  vencida: "bg-tile-yellow text-tile-foreground",
  aberta: "bg-tile-blue text-tile-foreground",
  efetivada: "bg-tile-olive text-tile-foreground",
};

const diaEMes = (iso: string | null) => (iso ? formatarData(iso).slice(0, 5) : "—");

/**
 * "Aguardando pagamento" (ou recebimento): as 4 contas em aberto do mês, da que vence primeiro à última, em cartões que
 * rolam na horizontal. A etiqueta da data tem a cor da situação. Cada cartão abre a conta na tabela.
 */
export async function Aguardando({ natureza, filtros, hoje }: { natureza: Natureza; filtros: FiltrosDeContas; hoje: string }) {
  const linhas = await lerPrimeiras(criarClienteAdmin(), natureza, filtroDoBloco(filtros, ["aberta", "vencida"]), {
    por: "vencimento",
    decrescente: false,
    quantas: 4,
  });
  return (
    <section aria-labelledby="titulo-aguardando">
      <h2 id="titulo-aguardando" className="font-heading text-lg font-semibold">
        {TEXTOS_DA_VISAO[natureza].aguardando}
      </h2>
      {linhas.length === 0 ? (
        <p className="mt-2 rounded-[20px] bg-card p-4 text-sm text-muted-foreground">Tudo em dia em {rotuloDoMes(filtros.mes)}.</p>
      ) : (
        <ul className="mt-2 flex snap-x gap-3 overflow-x-auto pb-1">
          {linhas.map((l) => (
            <li key={l.id} className="w-64 shrink-0 snap-start">
              <CartaoDaConta conta={l} natureza={natureza} filtros={filtros} hoje={hoje}>
                <div className="flex items-start justify-between gap-2">
                  <b className="truncate font-semibold">{l.fornecedor ?? "—"}</b>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", ETIQUETA[situacaoDaLinha(l)])}>
                    {diaEMes(l.data_vencimento)}
                  </span>
                </div>
                <p className="font-heading text-lg font-semibold tabular-nums">{formatarReais(l.valor)}</p>
                <p className="truncate text-xs text-muted-foreground">{l.item || l.categoria}</p>
              </CartaoDaConta>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Últimas baixas": as 6 contas pagas (ou recebidas) mais recentes do mês, com o valor efetivado em destaque. */
export async function UltimasBaixas({ natureza, filtros, hoje }: { natureza: Natureza; filtros: FiltrosDeContas; hoje: string }) {
  const doMes = { ...filtroDoBloco(filtros, ["efetivada"]), tipoDeData: "efetivacao" as const };
  const linhas = await lerPrimeiras(criarClienteAdmin(), natureza, doMes, { por: "efetivacao", decrescente: true, quantas: 6 });
  const entrada = natureza === "receber";
  return (
    <section aria-labelledby="titulo-baixas">
      <h2 id="titulo-baixas" className="font-heading text-lg font-semibold">
        Últimas baixas
      </h2>
      {linhas.length === 0 ? (
        <p className="mt-2 rounded-[20px] bg-card p-4 text-sm text-muted-foreground">
          Nenhuma conta {entrada ? "recebida" : "paga"} em {rotuloDoMes(filtros.mes)}.
        </p>
      ) : (
        <ul className="mt-2 flex snap-x gap-3 overflow-x-auto pb-1">
          {linhas.map((l) => (
            <li key={l.id} className="w-56 shrink-0 snap-start">
              <CartaoDaConta conta={l} natureza={natureza} filtros={filtros} hoje={hoje}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">{l.fornecedor ?? "—"}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatarData(l.data_efetivacao)}</span>
                </div>
                <p className={cn("font-heading text-lg font-semibold tabular-nums", entrada ? "text-chart-4" : "text-chart-2")}>
                  {entrada ? "+" : "−"} {formatarReais(l.efetivado)}
                </p>
                <p className="truncate text-xs text-muted-foreground">{l.numero ? `Nº ${l.numero} · ` : ""}{l.item || l.categoria}</p>
              </CartaoDaConta>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CartaoDaConta({
  conta,
  natureza,
  filtros,
  hoje,
  children,
}: {
  conta: LinhaDeConta;
  natureza: Natureza;
  filtros: FiltrosDeContas;
  hoje: string;
  children: React.ReactNode;
}) {
  const href = conta.data_vencimento
    ? linkDaConta({ natureza, vencimento: conta.data_vencimento, fornecedor: conta.fornecedor }, situacaoDaLinha(conta), filtros.aba, hoje)
    : undefined;
  const classe = "flex h-full flex-col gap-1 rounded-[20px] bg-card p-4 text-sm";
  return href ? (
    <Link href={href} className={cn(classe, "hover:bg-secondary")}>
      {children}
    </Link>
  ) : (
    <div className={classe}>{children}</div>
  );
}

export function ColunaCarregando() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-40 rounded-[20px]" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-32 rounded-[20px]" />
      ))}
    </div>
  );
}

export function CartoesCarregando() {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-28 w-64 shrink-0 rounded-[20px]" />
      ))}
    </div>
  );
}
