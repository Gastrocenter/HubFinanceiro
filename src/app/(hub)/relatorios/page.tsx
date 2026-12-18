import { Suspense } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { comQuery } from "@/dominio/endereco";
import { arredondarParaCentavos, centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import { percentual } from "@/dominio/indicadores-financeiros";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Aba, type Busca, type Mes } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { comFiltros, lerFiltros } from "@/contas/filtros";
import { periodoDoMes } from "@/contas/periodo";
import { filtroDoBloco, linkDoBloco } from "@/contas/visao-do-mes";
import type { Natureza } from "@/contas/consultar-contas";
import { atrasoPorIdade } from "@/relatorios/atraso";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerContasEmAberto } from "../dashboard/dados";

const NOMES: Record<Natureza, { atraso: string; maiores: string; pessoa: string; efetivado: string }> = {
  receber: { atraso: "A receber em atraso", maiores: "Maiores clientes", pessoa: "Cliente", efetivado: "Recebido" },
  pagar: { atraso: "A pagar em atraso", maiores: "Maiores fornecedores", pessoa: "Fornecedor", efetivado: "Pago" },
};

/** Atraso por idade de uma natureza: barras e tabela, e os meses de cada faixa com o link da tela de contas. */
async function Atraso({ natureza, aba, hoje }: { natureza: Natureza; aba: Aba; hoje: string }) {
  const faixas = atrasoPorIdade(await lerContasEmAberto(aba, hoje, hoje), natureza, hoje);
  const total = somarValores(faixas.map((f) => f.total));
  const maior = Math.max(1, ...faixas.map((f) => centavosParaDesenho(f.total)));
  const base = { ...lerFiltros({}, hoje), aba };
  return (
    <section aria-labelledby={`atraso-${natureza}`} className="rounded-[20px] bg-card p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`atraso-${natureza}`} className="font-heading text-lg font-semibold">{NOMES[natureza].atraso}</h2>
        <span className="font-heading text-lg font-semibold tabular-nums">{formatarReais(total)}</span>
      </div>
      <p className="text-xs text-muted-foreground">Contas vencidas em aberto, pelos dias desde o vencimento até hoje.</p>
      <ul className="mt-4 flex flex-col gap-3">
        {faixas.map((f) => (
          <li key={f.chave}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{f.rotulo}</span>
              <span className="tabular-nums">
                <b>{formatarReais(f.total)}</b> <span className="text-muted-foreground">· {f.contas} {f.contas === 1 ? "conta" : "contas"}</span>
              </span>
            </div>
            <span className="mt-1 block h-2.5 rounded-full bg-muted" aria-hidden>
              <span
                className={`block h-full rounded-full ${natureza === "pagar" ? "bg-chart-2" : "bg-chart-5"}`}
                style={{ width: `${(centavosParaDesenho(f.total) / maior) * 100}%` }}
              />
            </span>
            {f.meses.length > 0 && (
              <details className="mt-1 text-xs text-muted-foreground">
                <summary className="cursor-pointer">Ver por mês de vencimento ({f.meses.length})</summary>
                <ul className="mt-1 flex flex-col gap-0.5 pl-3">
                  {f.meses.map((m) => (
                    <li key={m.mes}>
                      <Link href={linkDoBloco(`/contas/${natureza}`, filtroDoBloco(base, ["vencida"], m.mes), hoje)} className="flex justify-between gap-2 hover:underline">
                        <span>{rotuloDoMes(m.mes)} · {m.contas} {m.contas === 1 ? "conta" : "contas"}</span>
                        <span className="tabular-nums">{formatarReais(m.total)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Maior = { nome: string; contas: number; total: string; total_geral: string };

/** Os 10 maiores clientes ou fornecedores do mês, pelo valor efetivado, sem paciente. Cada nome abre a tela de contas. */
async function Maiores({ natureza, mes, aba, hoje }: { natureza: Natureza; mes: Mes; aba: Aba; hoje: string }) {
  const { de, ate } = periodoDoMes(mes);
  const { data, error } = await criarClienteAdmin().rpc("maiores_por_valor", { p_natureza: natureza, p_aba: aba, p_de: de, p_ate: ate, p_quantos: 10 });
  if (error) throw new Error(`maiores de ${mes}: ${error.message}`);
  const linhas = (data ?? []) as Maior[];
  const geral = linhas[0]?.total_geral ?? "0";
  const base = { ...lerFiltros({}, hoje), aba };
  const n = NOMES[natureza];
  return (
    <section aria-labelledby={`maiores-${natureza}`} className="min-w-0">
      <h2 id={`maiores-${natureza}`} className="font-heading text-lg font-semibold">{n.maiores} de {rotuloDoMes(mes)}</h2>
      <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{n.pessoa}</TableHead>
              <TableHead className="text-right">Contas</TableHead>
              <TableHead className="text-right">{n.efetivado}</TableHead>
              <TableHead className="text-right">Participação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">Nada {natureza === "pagar" ? "pago" : "recebido"} neste mês.</TableCell>
              </TableRow>
            ) : (
              linhas.map((l) => (
                <TableRow key={l.nome}>
                  <TableCell className="font-medium">
                    <Link
                      href={comFiltros(`/contas/${natureza}`, base, { mes, ...periodoDoMes(mes), tipoDeData: "efetivacao", situacoes: ["efetivada"], fornecedor: l.nome }, hoje)}
                      className="hover:underline"
                    >
                      {l.nome}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{l.contas}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.total)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percentual(arredondarParaCentavos(l.total), arredondarParaCentavos(geral))?.texto ?? "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          {linhas.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total {natureza === "pagar" ? "pago" : "recebido"} no mês, paciente inclusive</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(geral)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </section>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_contas");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  // As planilhas de lançamentos são as da tela de contas: o mês inteiro, pela data de vencimento, na aba.
  const doMes = new URLSearchParams(query);
  doMes.delete("de");
  doMes.delete("ate");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Relatórios</h1>
          <p className="mt-1 text-sm text-muted-foreground">Atraso por idade e maiores clientes e fornecedores, do ProDoctor.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ControleDePeriodo hoje={hoje} />
          {(["receber", "pagar"] as const).map((n) => (
            <a key={n} href={comQuery(`/contas/${n}/exportar`, doMes.toString())} className={buttonVariants({ variant: "outline" })} download>
              <Download aria-hidden />
              Lançamentos a {n}
            </a>
          ))}
        </div>
      </header>
      <AbasDeUnidade hoje={hoje} />
      <Suspense key={`atraso-${aba}`} fallback={<EsqueletoDeTela indicadores={0} tabelas={2} largura="max-w-7xl" />}>
        <div className="grid gap-6 xl:grid-cols-2">
          <Atraso natureza="receber" aba={aba} hoje={hoje} />
          <Atraso natureza="pagar" aba={aba} hoje={hoje} />
        </div>
      </Suspense>
      <Suspense key={`maiores-${mes}-${aba}`} fallback={<EsqueletoDeTela indicadores={0} tabelas={2} largura="max-w-7xl" />}>
        <div className="grid gap-6 xl:grid-cols-2">
          <Maiores natureza="receber" mes={mes} aba={aba} hoje={hoje} />
          <Maiores natureza="pagar" mes={mes} aba={aba} hoje={hoje} />
        </div>
      </Suspense>
      <p className="text-xs text-muted-foreground">
        Paciente não aparece entre os maiores, para proteger os dados pessoais (LGPD). O filtro por nome da tela de contas
        acha o nome em qualquer parte: um nome contido em outro (por exemplo, &quot;Unimed&quot; e &quot;Unimed Seguros&quot;)
        traz os dois lá. O comparativo entre o orçado e o realizado ainda não existe, porque as metas da clínica não foram
        cadastradas.
      </p>
    </div>
  );
}

export default function Relatorios({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={0} tabelas={4} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
