import { Suspense } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, CalendarDays, Download, Stethoscope, TrendingUp, Users } from "lucide-react";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Busca, type Selecao } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import {
  dividirArredondando,
  lerOrdem,
  lerPeriodo,
  mediaPorDia,
  mesesDoPeriodo,
  ordenarRanking,
  type Agregado,
  type ColunaDoRanking,
  type Direcao,
  type Periodo,
} from "@/medicos/ranking";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { lerRanking } from "./dados";
import { PilulasDePeriodo } from "./pilulas-de-periodo";

const rotuloDoIntervalo = (meses: string[]) =>
  meses.length === 1 ? rotuloDoMes(meses[0]) : `${rotuloDoMes(meses[0])} a ${rotuloDoMes(meses.at(-1)!)}`;

const COLUNAS: { coluna: ColunaDoRanking; rotulo: string; direita?: boolean }[] = [
  { coluna: "nome", rotulo: "Médico" },
  { coluna: "especialidade", rotulo: "Especialidade" },
  { coluna: "procedimentos", rotulo: "Proced.", direita: true },
  { coluna: "bruto", rotulo: "Produzido", direita: true },
  { coluna: "glosa", rotulo: "Glosa", direita: true },
  { coluna: "ticket", rotulo: "Ticket médio", direita: true },
  { coluna: "repasse", rotulo: "Repasse", direita: true },
];

function Cabecalho({ query, coluna, direcao, verRepasse }: { query: string; coluna: ColunaDoRanking; direcao: Direcao; verRepasse: boolean }) {
  return (
    <TableRow>
      {COLUNAS.filter((c) => verRepasse || c.coluna !== "repasse").map((c) => {
        const ativa = c.coluna === coluna;
        // Primeiro clique: texto em ordem alfabética, número do maior para o menor.
        const proxima: Direcao = ativa ? (direcao === "desc" ? "asc" : "desc") : c.coluna === "nome" || c.coluna === "especialidade" ? "asc" : "desc";
        const Seta = direcao === "asc" ? ArrowUp : ArrowDown;
        return (
          <TableHead key={c.coluna} className={c.direita ? "text-right" : undefined} aria-sort={ativa ? (direcao === "asc" ? "ascending" : "descending") : undefined}>
            <Link href={comQuery("/medicos", trocarParametros(query, { ordem: c.coluna, dir: proxima }))} className="inline-flex items-center gap-1 hover:underline">
              {c.rotulo}
              {ativa && <Seta className="size-3.5" aria-hidden />}
            </Link>
          </TableHead>
        );
      })}
    </TableRow>
  );
}

function LinhaDeFora({ rotulo, a, verRepasse, href }: { rotulo: string; a: Agregado; verRepasse: boolean; href?: string }) {
  return (
    <TableRow>
      <TableCell colSpan={2}>{href ? <Link href={href} className="underline">{rotulo}</Link> : rotulo}</TableCell>
      <TableCell className="text-right tabular-nums">{a.procedimentos}</TableCell>
      <TableCell className="text-right tabular-nums">{formatarReais(a.bruto)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatarReais(a.glosa)}</TableCell>
      <TableCell />
      {verRepasse && <TableCell className="text-right tabular-nums">{a.repasseCentavos === null ? "—" : formatarCentavos(a.repasseCentavos)}</TableCell>}
    </TableRow>
  );
}

async function RankingDoPeriodo({ selecao, periodo, query, busca, verRepasse }: {
  selecao: Selecao; periodo: Periodo; query: string; busca: Busca; verRepasse: boolean;
}) {
  const meses = mesesDoPeriodo(selecao.mes, periodo);
  const ranking = await lerRanking(meses, selecao.aba, verRepasse);
  const { coluna, direcao } = lerOrdem(busca);
  const medicos = ordenarRanking(ranking.medicos, coluna, direcao);
  const comProducao = medicos.filter((m) => m.procedimentos > 0);
  const brutoDosMedicos = comProducao.reduce((s, m) => s + arredondarParaCentavos(m.bruto), 0n);
  const t = ranking.total;

  if (t.procedimentos === 0 && medicos.length === 0) {
    return <Vazio titulo={`Nenhum procedimento em ${rotuloDoIntervalo(meses)}`} descricao="Troque o mês ou o período para ver a produção dos médicos." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Procedimentos" Icone={Stethoscope} valor={String(t.procedimentos)}>
          {rotuloDoIntervalo(meses)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(t.bruto)}>
          Glosa de {formatarReais(t.glosa)}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Média por dia" Icone={CalendarDays} valor={mediaPorDia(t.procedimentos, ranking.dias)}>
          Procedimentos por dia com atendimento ({ranking.dias} {ranking.dias === 1 ? "dia" : "dias"})
        </BlocoDoMes>
        <BlocoDoMes
          fundo="amarelo"
          titulo="Média por médico"
          Icone={Users}
          valor={comProducao.length === 0 ? "—" : formatarCentavos(dividirArredondando(brutoDosMedicos, BigInt(comProducao.length)))}
        >
          Produzido por médico com atendimento ({comProducao.length})
        </BlocoDoMes>
      </div>

      <section aria-labelledby="titulo-ranking" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-ranking" className="font-heading text-lg font-semibold">Ranking de produtividade</h2>
          <a href={comQuery("/medicos/exportar", query)} className={buttonVariants({ variant: "outline", size: "sm" })} download>
            <Download aria-hidden />
            Exportar
          </a>
        </div>
        <div className="overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <Cabecalho query={query} coluna={coluna} direcao={direcao} verRepasse={verRepasse} />
            </TableHeader>
            <TableBody>
              {medicos.map((m) => (
                <TableRow key={m.chave}>
                  <TableCell className="font-medium">
                    {m.profissionalId !== null ? (
                      <Link href={comQuery(`/medicos/${m.profissionalId}`, trocarParametros(query, { ordem: null, dir: null }))} className="hover:underline">
                        {m.nome}
                      </Link>
                    ) : (
                      m.nome
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{m.especialidade ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.procedimentos}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.glosa)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.procedimentos === 0 ? "—" : formatarCentavos(m.ticketCentavos)}</TableCell>
                  {verRepasse && (
                    <TableCell className="text-right tabular-nums">{m.repasseCentavos === null ? "—" : formatarCentavos(m.repasseCentavos)}</TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              {ranking.outros.profissionais > 0 && (
                <LinhaDeFora rotulo={`Outros profissionais, não médicos (${ranking.outros.profissionais})`} a={ranking.outros} verRepasse={verRepasse} />
              )}
              {ranking.naoRevisados.profissionais > 0 && (
                <LinhaDeFora
                  rotulo={`Não revisados ou sem de-para (${ranking.naoRevisados.profissionais})`}
                  a={ranking.naoRevisados}
                  verRepasse={verRepasse}
                  href="/cadastros?tipo=profissional&filtro=a-revisar"
                />
              )}
              <LinhaDeFora rotulo="Total" a={t} verRepasse={verRepasse} />
            </TableFooter>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          Só entra no ranking quem está marcado como médico em Cadastros. O total soma todos os profissionais e é o mesmo da
          tela de receita{verRepasse ? "; o repasse é o dos lotes de cada mês, como na tela de repasses" : ""}. A taxa de
          ocupação não aparece: o Hub não recebe a agenda de atendimentos.
        </p>
      </section>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const verRepasse = temPermissao(sessao.perfis, "ver_repasse");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const periodo = lerPeriodo(endereco);
  const query = paraQuery(endereco);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Médicos e produtividade</h1>
          <p className="mt-1 text-sm text-muted-foreground">Procedimentos do ProDoctor pela data do atendimento, por médico.</p>
        </div>
        <ControleDePeriodo hoje={hoje} />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AbasDeUnidade hoje={hoje} />
        <PilulasDePeriodo caminho="/medicos" query={query} periodo={periodo} />
      </div>
      <AvisoDeUnidade aba={selecao.aba} />
      <Suspense key={`${selecao.mes}-${selecao.aba}-${periodo}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
        <RankingDoPeriodo selecao={selecao} periodo={periodo} query={query} busca={endereco} verRepasse={verRepasse} />
      </Suspense>
    </div>
  );
}

export default function Medicos({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
