import { Suspense } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Download, Wallet } from "lucide-react";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, mesDe, paraQuery, type Aba, type Busca, type Mes } from "@/dominio/selecao";
import { compararValores, somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { MODOS, ROTULO_DO_MODO, lerModo, montarFluxo, periodoDoFluxo, rotuloDoPonto, type ModoDoFluxo } from "@/fluxo/fluxo";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Pilulas } from "@/components/pilulas";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerFluxo } from "./dados";
import { GraficoDoFluxo, type PontoDoGrafico } from "./grafico-do-fluxo";

const cor = (v: string) => (compararValores(v, "0") < 0 ? "text-destructive" : undefined);

async function Fluxo({ mes, aba, modo, hoje, query }: { mes: Mes; aba: Aba; modo: ModoDoFluxo; hoje: string; query: string }) {
  const periodo = periodoDoFluxo(mes, modo);
  const f = montarFluxo(await lerFluxo(aba, periodo.de, periodo.ate, hoje), modo, periodo);
  const hojeNoPonto = modo === "diario" ? hoje : mesDe(hoje);
  const pontos: PontoDoGrafico[] = f.pontos.map((p) => ({
    rotulo: modo === "diario" ? p.chave.slice(8) : rotuloDoMes(p.chave).slice(0, 3),
    entradasRealizadas: centavosParaDesenho(p.realizado.entradas),
    entradasProjetadas: centavosParaDesenho(p.projetado.entradas),
    saidasRealizadas: centavosParaDesenho(p.realizado.saidas),
    saidasProjetadas: centavosParaDesenho(p.projetado.saidas),
    acumulado: centavosParaDesenho(p.acumulado),
    texto: {
      entradas: formatarReais(somarValores([p.realizado.entradas, p.projetado.entradas])),
      saidas: formatarReais(somarValores([p.realizado.saidas, p.projetado.saidas])),
      resultado: formatarReais(p.resultado),
      acumulado: formatarReais(p.acumulado),
      projetado: compararValores(p.projetado.entradas, "0") !== 0 || compararValores(p.projetado.saidas, "0") !== 0,
    },
  }));
  const resultado = somarValores([f.realizado.resultado, f.projetado.resultado]);
  // No diário, só os dias com movimento vão para a tabela (o gráfico mostra todos).
  const temMovimento = (p: (typeof f.pontos)[number]) =>
    [p.realizado.entradas, p.realizado.saidas, p.projetado.entradas, p.projetado.saidas].some((v) => compararValores(v, "0") !== 0);
  const linhas = modo === "diario" ? f.pontos.filter((p) => temMovimento(p) || p.chave === hoje) : f.pontos;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="rosa" titulo="Entradas" Icone={ArrowDownLeft} valor={formatarReais(somarValores([f.realizado.entradas, f.projetado.entradas]))}>
          {formatarReais(f.realizado.entradas)} recebidos · {formatarReais(f.projetado.entradas)} a receber
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Saídas" Icone={ArrowUpRight} valor={formatarReais(somarValores([f.realizado.saidas, f.projetado.saidas]))}>
          {formatarReais(f.realizado.saidas)} pagos · {formatarReais(f.projetado.saidas)} a pagar
        </BlocoDoMes>
        <BlocoDoMes fundo="escuro" titulo="Resultado do período" Icone={Wallet} valor={formatarReais(resultado)}>
          Realizado {formatarReais(f.realizado.resultado)} · projetado {formatarReais(f.projetado.resultado)}
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Vencido em aberto" Icone={AlertTriangle} valor={formatarReais(f.vencido.resultado)}>
          {formatarReais(f.vencido.entradas)} a receber e {formatarReais(f.vencido.saidas)} a pagar, de qualquer data ({f.vencido.contas}{" "}
          {f.vencido.contas === 1 ? "conta" : "contas"}). Fora dos dias.
        </BlocoDoMes>
      </div>

      <section aria-labelledby="titulo-grafico" className="rounded-[20px] bg-card p-4 sm:p-5">
        <h2 id="titulo-grafico" className="font-heading text-lg font-semibold">
          {modo === "diario" ? `Dia a dia em ${rotuloDoMes(mes)}` : `${rotuloDoMes(mesDe(periodo.de))} a ${rotuloDoMes(mesDe(periodo.ate))}`}
        </h2>
        <p className="mb-3 text-xs text-muted-foreground">
          O acumulado começa em zero no início do período: o Hub ainda não sabe o saldo do banco, que entra quando o Omie ler
          as contas correntes (issues 24 e 40).
        </p>
        <GraficoDoFluxo pontos={pontos} />
      </section>

      <section aria-labelledby="titulo-tabela" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-tabela" className="font-heading text-lg font-semibold">{modo === "diario" ? "Dias com movimento" : "Mês a mês"}</h2>
          <div className="flex flex-wrap gap-2">
            <a href={comQuery("/fluxo/exportar", query)} className={buttonVariants({ variant: "outline", size: "sm" })} download>
              <Download aria-hidden />
              Exportar tabela
            </a>
            {/* Os pagamentos e recebimentos do período, no layout da aba PGR e REC da planilha da clínica (issue 42). */}
            <a href={comQuery("/fluxo/movimentos", query)} className={buttonVariants({ variant: "outline", size: "sm" })} download>
              <Download aria-hidden />
              Movimentos (PGR e REC)
            </a>
          </div>
        </div>
        <div className="overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{modo === "diario" ? "Dia" : "Mês"}</TableHead>
                <TableHead className="text-right">Entradas</TableHead>
                <TableHead className="text-right">Saídas</TableHead>
                <TableHead className="text-right">Resultado</TableHead>
                <TableHead className="text-right">Acumulado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((p) => {
                const futuro = p.chave > hojeNoPonto;
                return (
                  <TableRow key={p.chave} className={cn(p.chave === hojeNoPonto && "bg-secondary/60")}>
                    <TableCell className="whitespace-nowrap">
                      {rotuloDoPonto(p.chave, modo)}
                      {p.chave === hojeNoPonto && <span className="ml-2 text-xs text-muted-foreground">{modo === "diario" ? "hoje" : "mês atual"}</span>}
                      {futuro && <span className="ml-2 text-xs text-muted-foreground">projetado</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(somarValores([p.realizado.entradas, p.projetado.entradas]))}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(somarValores([p.realizado.saidas, p.projetado.saidas]))}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", cor(p.resultado))}>{formatarReais(p.resultado)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", cor(p.acumulado))}>{formatarReais(p.acumulado)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Período</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(somarValores([f.realizado.entradas, f.projetado.entradas]))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(somarValores([f.realizado.saidas, f.projetado.saidas]))}</TableCell>
                <TableCell className={cn("text-right tabular-nums", cor(resultado))}>{formatarReais(resultado)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          Realizado pela data do pagamento ou recebimento; projetado pelo vencimento, de hoje em diante. Transferência e
          abertura/fechamento de caixa ficam fora, como no resultado. Abaixo da linha (investimento e retirada), fora do
          acumulado: {formatarReais(f.abaixoDaLinha.entradas)} de entradas e {formatarReais(f.abaixoDaLinha.saidas)} de saídas no período.
        </p>
      </section>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_contas");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const modo = lerModo(endereco);
  const query = paraQuery(endereco);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Fluxo de caixa</h1>
          <p className="mt-1 text-sm text-muted-foreground">O que entrou e saiu, e o que ainda vai entrar e sair, do ProDoctor.</p>
        </div>
        <ControleDePeriodo hoje={hoje} />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AbasDeUnidade hoje={hoje} />
        <Pilulas
          rotulo="Visão"
          opcoes={MODOS.map((m) => ({ href: comQuery("/fluxo", trocarParametros(query, { modo: m === "diario" ? null : m })), rotulo: ROTULO_DO_MODO[m], ativa: m === modo }))}
        />
      </div>
      <Suspense key={`${mes}-${aba}-${modo}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
        <Fluxo mes={mes} aba={aba} modo={modo} hoje={hoje} query={query} />
      </Suspense>
    </div>
  );
}

export default function PaginaDoFluxo({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
