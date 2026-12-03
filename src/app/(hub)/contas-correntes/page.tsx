import { Suspense } from "react";
import Link from "next/link";
import { Banknote, Download, Landmark, PiggyBank, CircleHelp } from "lucide-react";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, primeiro, type Aba, type Busca, type Mes } from "@/dominio/selecao";
import { compararValores, negarValor, somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { periodoDoMes } from "@/contas/periodo";
import { linkDaConta } from "@/contas/visao-do-mes";
import { ROTULO_DO_TIPO, montarCartoes, type CartaoDaConta, type TipoDeConta } from "@/contas-correntes/contas-correntes";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status } from "@/components/status";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { lerMovimentoPorConta, lerMovimentosDaConta } from "./dados";

/** As cores do finora, uma por conta, em rodízio. */
const FUNDOS = ["bg-tile-pink", "bg-tile-blue", "bg-tile-yellow", "bg-tile-olive"];
const ICONE: Record<TipoDeConta, typeof Landmark> = { banco: Landmark, caixa: Banknote, investimento: PiggyBank, sem_conta: CircleHelp };

function Cartao({ c, i, href, aberto }: { c: CartaoDaConta; i: number; href: string; aberto: boolean }) {
  const Icone = ICONE[c.tipo];
  return (
    <section className={cn("em-tile flex flex-col gap-2 rounded-[20px] p-4 sm:p-5", FUNDOS[i % FUNDOS.length], aberto && "ring-2 ring-foreground")}>
      <h2 className="flex items-center gap-2 text-base font-medium">
        <Icone className="size-4.5" aria-hidden />
        <span className="truncate" title={c.conta}>{c.conta}</span>
      </h2>
      <p className="text-xs text-muted-foreground">{ROTULO_DO_TIPO[c.tipo]} · {c.contas} {c.contas === 1 ? "baixa" : "baixas"}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm tabular-nums">
        <dt>Entradas</dt>
        <dd className="text-right">{formatarReais(c.entradas)}</dd>
        <dt>Saídas</dt>
        <dd className="text-right">{formatarReais(c.saidas)}</dd>
        <dt className="font-semibold">No resultado</dt>
        <dd className="text-right font-heading text-lg font-semibold">{formatarReais(c.noResultado)}</dd>
      </dl>
      {compararValores(c.transferencias, "0") !== 0 && (
        <p className="text-xs text-muted-foreground">{formatarReais(c.transferencias)} em transferência e caixa (fora do resultado)</p>
      )}
      <Link href={href} className="mt-auto text-sm font-semibold underline underline-offset-4" aria-current={aberto ? "true" : undefined}>
        Ver movimentos
      </Link>
    </section>
  );
}

async function Movimentos({ conta, mes, aba, hoje, query, cartao }: { conta: string; mes: Mes; aba: Aba; hoje: string; query: string; cartao?: CartaoDaConta }) {
  const { de, ate } = periodoDoMes(mes);
  const movimentos = await lerMovimentosDaConta(aba, de, ate, conta);
  const sinal = (m: (typeof movimentos)[number]) => (m.natureza === "receber" ? m.valor : negarValor(m.valor));
  const total = somarValores(movimentos.map(sinal));
  return (
    <section id="movimentos" aria-labelledby="titulo-movimentos" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-movimentos" className="font-heading text-lg font-semibold">Movimentos de {conta} em {rotuloDoMes(mes)}</h2>
        <a href={comQuery("/contas-correntes/exportar", query)} className={buttonVariants({ variant: "outline", size: "sm" })} download>
          <Download aria-hidden />
          Exportar
        </a>
      </div>
      <div className="overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Fornecedor ou cliente</TableHead>
              <TableHead>Forma</TableHead>
              <TableHead className="text-right">Valor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {movimentos.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {m.data_vencimento ? (
                    <Link
                      href={linkDaConta({ natureza: m.natureza, vencimento: m.data_vencimento, fornecedor: m.fornecedor === "Paciente" ? null : m.fornecedor }, "efetivada", aba, hoje)}
                      className="hover:underline"
                      title="Abrir na tela de contas"
                    >
                      {formatarData(m.data_efetivacao)}
                    </Link>
                  ) : (
                    formatarData(m.data_efetivacao)
                  )}
                </TableCell>
                <TableCell>
                  {m.categoria}
                  {m.fora && <Status tom="neutro" className="ml-2">transferência ou caixa</Status>}
                  {m.abaixo_da_linha && <Status tom="neutro" className="ml-2">abaixo da linha</Status>}
                </TableCell>
                <TableCell className="max-w-56 truncate" title={m.fornecedor ?? undefined}>{m.fornecedor ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap">{m.forma_efetivacao ?? "—"}</TableCell>
                <TableCell className={cn("text-right tabular-nums", m.natureza === "receber" ? "text-success" : "text-destructive")}>
                  {m.natureza === "receber" ? "+" : "−"} {formatarReais(m.valor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={4}>{movimentos.length} movimentos · entradas menos saídas</TableCell>
              <TableCell className="text-right tabular-nums">{formatarReais(total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      {cartao && (
        <p className="text-xs text-muted-foreground">
          Confere com o cartão: entradas {formatarReais(cartao.entradas)} − saídas {formatarReais(cartao.saidas)}. A data abre a
          conta na tela de contas, pelo dia do vencimento.
        </p>
      )}
    </section>
  );
}

async function Correntes({ mes, aba, hoje, query, conta }: { mes: Mes; aba: Aba; hoje: string; query: string; conta: string | undefined }) {
  const { de, ate } = periodoDoMes(mes);
  const cartoes = montarCartoes(await lerMovimentoPorConta(aba, de, ate));
  if (cartoes.length === 0) {
    return <Vazio titulo={`Nenhuma baixa em ${rotuloDoMes(mes)}`} descricao="As contas pagas e recebidas no mês aparecem aqui, por conta corrente." />;
  }
  const noResultado = somarValores(cartoes.map((c) => c.noResultado));
  const aberto = cartoes.find((c) => c.conta === conta);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cartoes.map((c, i) => (
          <Cartao key={c.conta} c={c} i={i} aberto={c.conta === conta} href={`${comQuery("/contas-correntes", trocarParametros(query, { conta: c.conta }))}#movimentos`} />
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Somando as contas, sem transferência, caixa, investimento e retirada: <b className="text-foreground">{formatarReais(noResultado)}</b>. É o
        resultado realizado de {rotuloDoMes(mes)}, o mesmo do painel.
      </p>
      {conta && (
        <Suspense key={conta} fallback={<EsqueletoDeTela indicadores={0} tabelas={1} largura="max-w-7xl" />}>
          <Movimentos conta={conta} mes={mes} aba={aba} hoje={hoje} query={query} cartao={aberto} />
        </Suspense>
      )}
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_contas");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const conta = primeiro(endereco, "conta")?.trim() || undefined;
  const query = paraQuery(endereco);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Contas correntes</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Onde cada pagamento e recebimento foi baixado no ProDoctor. Sem saldo: o saldo vem do banco e entra com o Omie
            (issue 24). Até lá, só o movimento do mês.
          </p>
        </div>
        <ControleDePeriodo hoje={hoje} />
      </header>
      <AbasDeUnidade hoje={hoje} />
      <Suspense key={`${mes}-${aba}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
        <Correntes mes={mes} aba={aba} hoje={hoje} query={query} conta={conta} />
      </Suspense>
    </div>
  );
}

export default function ContasCorrentes({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
