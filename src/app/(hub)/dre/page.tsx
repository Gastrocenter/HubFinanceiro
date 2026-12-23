import { Suspense } from "react";
import Link from "next/link";
import { Download, Scale, TrendingUp, TriangleAlert, Wallet, PiggyBank } from "lucide-react";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarData } from "@/dominio/formatar-data";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { percentual } from "@/dominio/indicadores-financeiros";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, mesDe, paraQuery, primeiro, type Aba, type Busca, type Mes } from "@/dominio/selecao";
import { compararValores, negarValor, somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { linkDaConta } from "@/contas/visao-do-mes";
import {
  INICIO_DO_DRE,
  MESES_PARA_O_REPASSE_FECHAR,
  SEM_GRUPO,
  lerRegime,
  mediaDosUltimos,
  mesesDoDre,
  mesesParciais,
  type Dre,
  type Regime,
} from "@/dre/dre";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { BotaoImprimir } from "./botao-imprimir";
import { lerContasDoDre, lerDre, lerProducaoSemRepasse } from "./dados";

const negativo = (v: string) => compararValores(v, "0") < 0;

type Detalhe = { grupo: string; item: string | null; mes: Mes };

function lerDetalhe(busca: Busca): Detalhe | null {
  const grupo = primeiro(busca, "grupo");
  const mes = primeiro(busca, "dmes");
  if (!grupo || !mes || !/^\d{4}-\d{2}$/.test(mes)) return null;
  return { grupo, item: primeiro(busca, "item") ?? null, mes };
}

/** Um valor da tabela: o número, e o link que abre as contas que o somam. */
function Valor({ valor, href, forte }: { valor: string; href?: string; forte?: boolean }) {
  const texto = formatarReais(valor);
  const classe = cn("tabular-nums", negativo(valor) && "text-destructive", forte && "font-semibold");
  if (!href || compararValores(valor, "0") === 0) return <span className={cn(classe, compararValores(valor, "0") === 0 && "text-muted-foreground")}>{texto}</span>;
  return (
    <Link href={href} className={cn(classe, "underline-offset-2 hover:underline")} scroll={false}>
      {texto}
    </Link>
  );
}

/** Na competência os valores não abrem as contas: o detalhe lista as contas pela data de pagamento, que é o caixa. */
function Tabela({ d, query, comLinks }: { d: Dre; query: string; comLinks: boolean }) {
  const link = (grupo: string, mes: Mes, item?: string) =>
    comLinks ? `${comQuery("/dre", trocarParametros(query, { grupo, dmes: mes, item: item ?? null }))}#detalhe` : undefined;
  return (
    <div className="overflow-x-auto rounded-[20px] bg-card px-1 print:overflow-visible">
      <Table className="min-w-[44rem]">
        <TableHeader>
          <TableRow>
            <TableHead className="sticky left-0 z-10 min-w-64 bg-card">Linha</TableHead>
            {d.meses.map((m) => (
              <TableHead key={m} className="text-right">{rotuloDoMes(m)}</TableHead>
            ))}
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {d.linhas.map((l) => {
            if (l.tipo === "percentual") {
              return (
                <TableRow key={l.chave} className="text-xs text-muted-foreground">
                  <TableCell className="sticky left-0 bg-card pl-6">{l.rotulo}</TableCell>
                  {d.meses.map((m) => (
                    <TableCell key={m} className="text-right tabular-nums">{l.valores[m]?.texto ?? "—"}</TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{l.total?.texto ?? "—"}</TableCell>
                </TableRow>
              );
            }
            if (l.tipo === "subtotal") {
              return (
                <TableRow key={l.chave} className={cn(l.destaque ? "bg-secondary/70 font-semibold" : "font-semibold")}>
                  <TableCell className={cn("sticky left-0 uppercase", l.destaque ? "bg-secondary" : "bg-card")}>{l.rotulo}</TableCell>
                  {d.meses.map((m) => (
                    <TableCell key={m} className="text-right"><Valor valor={l.valores[m]} forte /></TableCell>
                  ))}
                  <TableCell className="text-right"><Valor valor={l.total} forte /></TableCell>
                </TableRow>
              );
            }
            return [
              <TableRow key={l.chave} className={cn("font-medium", l.grupo === SEM_GRUPO && "bg-warning/15")}>
                <TableCell className="sticky left-0 bg-card">{l.rotulo}</TableCell>
                {d.meses.map((m) => (
                  <TableCell key={m} className="text-right"><Valor valor={l.valores[m]} href={link(l.grupo, m)} /></TableCell>
                ))}
                <TableCell className="text-right"><Valor valor={l.total} /></TableCell>
              </TableRow>,
              ...l.itens.map((i) => (
                <TableRow key={i.chave} className="text-xs text-muted-foreground">
                  <TableCell className="sticky left-0 bg-card pl-6">{i.rotulo}</TableCell>
                  {d.meses.map((m) => (
                    <TableCell key={m} className="text-right"><Valor valor={i.valores[m]} href={link(i.grupo, m, i.item)} /></TableCell>
                  ))}
                  <TableCell className="text-right"><Valor valor={i.total} /></TableCell>
                </TableRow>
              )),
            ];
          })}
        </TableBody>
      </Table>
    </div>
  );
}

async function DetalheDoValor({ detalhe, aba, hoje, query }: { detalhe: Detalhe; aba: Aba; hoje: string; query: string }) {
  const contas = await lerContasDoDre(aba, detalhe.mes, detalhe.grupo, detalhe.item);
  const saldo = somarValores(contas.map((c) => (c.natureza === "receber" ? c.valor : negarValor(c.valor))));
  const fechar = comQuery("/dre", trocarParametros(query, { grupo: null, dmes: null, item: null }));
  return (
    <section id="detalhe" aria-labelledby="titulo-detalhe" className="flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-detalhe" className="font-heading text-lg font-semibold">
          {detalhe.item ?? (detalhe.grupo === SEM_GRUPO ? "Itens sem grupo" : "Contas do grupo")} em {rotuloDoMes(detalhe.mes)}
        </h2>
        <Link href={fechar} className="text-sm underline" scroll={false}>Fechar</Link>
      </div>
      <div className="overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pago ou recebido em</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Fornecedor ou cliente</TableHead>
              <TableHead className="text-right">Valor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contas.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {c.data_vencimento ? (
                    <Link
                      href={linkDaConta({ natureza: c.natureza, vencimento: c.data_vencimento, fornecedor: c.fornecedor === "Paciente" ? null : c.fornecedor }, "efetivada", aba, hoje)}
                      className="hover:underline"
                      title="Abrir na tela de contas"
                    >
                      {formatarData(c.data_efetivacao)}
                    </Link>
                  ) : (
                    formatarData(c.data_efetivacao)
                  )}
                </TableCell>
                <TableCell>{c.item}</TableCell>
                <TableCell className="max-w-56 truncate" title={c.fornecedor ?? undefined}>{c.fornecedor ?? "—"}</TableCell>
                <TableCell className={cn("text-right tabular-nums", c.natureza === "receber" ? "text-success" : "text-destructive")}>
                  {c.natureza === "receber" ? "+" : "−"} {formatarReais(c.valor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3}>{contas.length} contas · entradas menos saídas</TableCell>
              <TableCell className="text-right tabular-nums">{formatarReais(saldo)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </section>
  );
}

/** Caixa ou competência, como links: o regime fica no endereço e vale para a exportação. */
function SeletorDeRegime({ regime, query }: { regime: Regime; query: string }) {
  const opcoes: { valor: Regime; rotulo: string }[] = [
    { valor: "caixa", rotulo: "Caixa" },
    { valor: "competencia", rotulo: "Competência" },
  ];
  return (
    <nav aria-label="Regime do DRE" className="inline-flex rounded-lg border bg-card p-0.5">
      {opcoes.map((o) => (
        <Link
          key={o.valor}
          href={comQuery("/dre", trocarParametros(query, { regime: o.valor === "caixa" ? null : o.valor, grupo: null, dmes: null, item: null }))}
          aria-current={o.valor === regime ? "true" : undefined}
          scroll={false}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            o.valor === regime ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.rotulo}
        </Link>
      ))}
    </nav>
  );
}

async function Demonstrativo({
  mes,
  aba,
  hoje,
  query,
  detalhe,
  regime,
}: {
  mes: Mes;
  aba: Aba;
  hoje: string;
  query: string;
  detalhe: Detalhe | null;
  regime: Regime;
}) {
  const meses = mesesDoDre(mes);
  const competencia = regime === "competencia";
  const [d, producao] = await Promise.all([
    lerDre(aba, meses, regime),
    competencia && mes >= INICIO_DO_DRE ? lerProducaoSemRepasse(aba, meses) : [],
  ]);
  const parciais = mesesParciais(producao, mesDe(hoje));
  const ultimo = meses.at(-1)!;
  const ro = d.receitaOperacional[ultimo];
  const margemPct = percentual(arredondarParaCentavos(d.margemDeContribuicao[ultimo]), arredondarParaCentavos(ro));
  const mediaAntes = mediaDosUltimos(d.antesDoInvestimento, meses);
  const mediaApos = mediaDosUltimos(d.aposOInvestimento, meses);
  const vazio = d.linhas.every((l) => l.tipo === "percentual" || compararValores(l.total, "0") === 0);

  if (mes < INICIO_DO_DRE) {
    return (
      <Vazio
        titulo="O DRE do Hub começa em outubro de 2026"
        descricao="Antes disso, o financeiro da clínica estava na planilha de conciliação bancária, e não no ProDoctor."
      />
    );
  }
  if (vazio) {
    return competencia ? (
      <Vazio titulo={`Nada produzido ou lançado até ${rotuloDoMes(mes)}`} descricao="O DRE por competência soma a produção e as contas lançadas no mês." />
    ) : (
      <Vazio titulo={`Nada pago ou recebido até ${rotuloDoMes(mes)}`} descricao="O DRE soma as contas pagas e recebidas no mês." />
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="rosa" titulo="Receita operacional" Icone={TrendingUp} valor={formatarReais(ro)}>
          {competencia ? "Produzida" : "Recebida"} em {rotuloDoMes(ultimo)}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Margem de contribuição" Icone={Scale} valor={formatarReais(d.margemDeContribuicao[ultimo])}>
          {margemPct ? `${margemPct.texto} da receita operacional` : "Sem receita operacional no mês"}
        </BlocoDoMes>
        <BlocoDoMes fundo="escuro" titulo="Antes do investimento" Icone={Wallet} valor={formatarReais(d.antesDoInvestimento[ultimo])}>
          Resultado líquido de {rotuloDoMes(ultimo)}
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Após a retirada" Icone={PiggyBank} valor={formatarReais(d.aposARetirada[ultimo])}>
          Depois do investimento e da retirada
        </BlocoDoMes>
      </div>

      {parciais.length > 0 && (
        <Alert variant="atencao" className="print:hidden">
          <TriangleAlert />
          <AlertTitle>
            {parciais.length === 1 ? `${rotuloDoMes(parciais[0].mes)} ainda é parcial` : "Meses ainda parciais"}
          </AlertTitle>
          <AlertDescription>
            <p>
              O repasse leva até {MESES_PARA_O_REPASSE_FECHAR} meses para fechar depois do atendimento, e o Hub não estima o
              que falta: o custo variável desses meses ainda vai crescer.
            </p>
            <ul className="mt-1 list-disc pl-5">
              {parciais.map((p) => (
                <li key={p.mes}>
                  {rotuloDoMes(p.mes)}: {p.semRepasse.toLocaleString("pt-BR")} de {p.procedimentos.toLocaleString("pt-BR")}{" "}
                  procedimentos ainda sem repasse
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {d.itensSemGrupo > 0 && (
        <Alert variant="atencao" className="print:hidden">
          <TriangleAlert />
          <AlertTitle>
            {d.itensSemGrupo} {d.itensSemGrupo === 1 ? "item ainda sem grupo do DRE" : "itens ainda sem grupo do DRE"}
          </AlertTitle>
          <AlertDescription>
            Eles entram no resultado, numa linha à parte. Escolha o grupo de cada um em{" "}
            <Link href="/cadastros/categorias" className="underline">Cadastros → Categorias</Link>, no botão &quot;DRE&quot;.
          </AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="titulo-dre" className="flex flex-col gap-3">
        <h2 id="titulo-dre" className="sr-only">Demonstrativo</h2>
        <Tabela d={d} query={query} comLinks={!competencia} />
        {competencia ? (
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              Regime de competência: a receita é a produção do mês do atendimento (bruto − glosa + recuperado), numa linha
              só, e o repasse dos honorários médicos entra no mês do atendimento. As outras contas entram no mês em que
              foram lançadas, pagas ou não.
            </li>
            <li>
              Ficam fora da receita os convênios &quot;Pagto Direto para o Médico&quot;: ainda não está decidido se são
              receita da clínica. Na Unimed, a produção já é só a parte da clínica; o honorário vai direto ao médico.
            </li>
            <li>O pacote de injetáveis entra inteiro no mês do protocolo: a exportação não traz o valor de cada sessão.</li>
            <li>O repasse da Stella à Sabin fica fora: cada unidade já tem a própria produção.</li>
            <li>Os valores não abrem as contas aqui; para isso, use o caixa.</li>
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            Regime de caixa: cada conta entra no mês em que foi paga ou recebida. Transferência entre contas, abertura e
            fechamento de caixa e transição de sistema ficam fora. Convênio da Sabin que paga na conta da Stella conta na
            Stella; o repasse da Stella à Sabin entra nas duas unidades e sai da visão de todas. Cada valor abre as contas
            que o somam.
          </p>
        )}
      </section>

      {detalhe && !competencia && (
        <Suspense key={`${detalhe.grupo}-${detalhe.item}-${detalhe.mes}`} fallback={<EsqueletoDeTela indicadores={0} tabelas={1} largura="max-w-7xl" />}>
          <DetalheDoValor detalhe={detalhe} aba={aba} hoje={hoje} query={query} />
        </Suspense>
      )}

      <section aria-labelledby="titulo-indicadores" className="rounded-[20px] bg-card p-4 sm:p-5">
        <h2 id="titulo-indicadores" className="font-heading text-lg font-semibold">Indicadores financeiros</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Lucro médio antes do investimento (últimos {Math.min(3, meses.length)} meses)</dt>
            <dd className="font-heading text-xl font-semibold tabular-nums">{mediaAntes === null ? "—" : formatarCentavos(mediaAntes)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Lucro médio após o investimento (últimos {Math.min(3, meses.length)} meses)</dt>
            <dd className="font-heading text-xl font-semibold tabular-nums">{mediaApos === null ? "—" : formatarCentavos(mediaApos)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Como diz a planilha da clínica, a margem de lucro não é um indicador confiável aqui: a receita operacional não tem
          os valores que os médicos recebem diretamente.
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
  const query = paraQuery(endereco);
  const meses = mesesDoDre(mes);
  const regime = lerRegime(primeiro(endereco, "regime"));
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">DRE gerencial</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {meses.length > 1 ? `${rotuloDoMes(meses[0])} a ${rotuloDoMes(meses.at(-1)!)}` : rotuloDoMes(meses[0])},{" "}
            {regime === "caixa" ? "pela data de pagamento e recebimento" : "pela data do atendimento e do lançamento"}, com o
            plano gerencial da clínica.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <SeletorDeRegime regime={regime} query={query} />
          <ControleDePeriodo hoje={hoje} />
          <a href={comQuery("/dre/exportar", trocarParametros(query, { grupo: null, dmes: null, item: null }))} className={buttonVariants({ variant: "outline" })} download>
            <Download aria-hidden />
            Exportar
          </a>
          <BotaoImprimir />
        </div>
      </header>
      <div className="print:hidden">
        <AbasDeUnidade hoje={hoje} />
        <AvisoDeUnidade aba={aba} />
      </div>
      <Suspense key={`${mes}-${aba}-${regime}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
        <Demonstrativo mes={mes} aba={aba} hoje={hoje} query={query} detalhe={lerDetalhe(endereco)} regime={regime} />
      </Suspense>
    </div>
  );
}

export default function PaginaDoDre({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
