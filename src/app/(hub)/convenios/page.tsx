import { Suspense } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Ban, Download, TrendingUp, Wallet } from "lucide-react";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Busca, type Selecao } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import {
  lerOrdemDosConvenios,
  ordenarConvenios,
  rotuloDaUnidade,
  taxaDeGlosa,
  type ColunaDosConvenios,
} from "@/convenios/convenios";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { lerConvenios } from "./dados";

const COLUNAS: { coluna: ColunaDosConvenios; rotulo: string; direita?: boolean }[] = [
  { coluna: "nome", rotulo: "Convênio" },
  { coluna: "unidade", rotulo: "Unidade" },
  { coluna: "bruto", rotulo: "Produzido", direita: true },
  { coluna: "glosa", rotulo: "Glosa", direita: true },
  { coluna: "taxa", rotulo: "Taxa", direita: true },
  { coluna: "recuperado", rotulo: "Recuperado", direita: true },
  { coluna: "a_receber", rotulo: "A receber", direita: true },
];

async function Lista({ selecao, query, busca }: { selecao: Selecao; query: string; busca: Busca }) {
  const linhas = await lerConvenios(selecao.mes, selecao.aba);
  const { coluna, direcao } = lerOrdemDosConvenios(busca);
  const ordenadas = ordenarConvenios(linhas, coluna, direcao);
  const soma = (c: "bruto" | "glosa" | "recuperado" | "a_receber") => somarValores(linhas.map((l) => l[c]));
  const bruto = soma("bruto");
  const glosa = soma("glosa");
  const procedimentos = linhas.reduce((s, l) => s + l.procedimentos, 0);
  const taxa = taxaDeGlosa(glosa, bruto);

  if (linhas.length === 0) {
    return <Vazio titulo={`Nenhum convênio com produção em ${rotuloDoMes(selecao.mes)}`} descricao="Nem conta a receber em aberto nesta aba." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(bruto)}>
          {procedimentos} procedimentos em {rotuloDoMes(selecao.mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Glosado" Icone={Ban} valor={formatarReais(glosa)}>
          {taxa ? `${taxa.texto} do produzido` : "Sem produção no mês"}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Recuperado" Icone={TrendingUp} valor={formatarReais(soma("recuperado"))}>
          Glosa revertida no mês
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="A receber" Icone={Wallet} valor={formatarReais(soma("a_receber"))}>
          Contas de convênio em aberto, de qualquer vencimento
        </BlocoDoMes>
      </div>

      <section aria-labelledby="titulo-convenios" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-convenios" className="font-heading text-lg font-semibold">Convênios em {rotuloDoMes(selecao.mes)}</h2>
          <a href={comQuery("/convenios/exportar", query)} className={buttonVariants({ variant: "outline", size: "sm" })} download>
            <Download aria-hidden />
            Exportar
          </a>
        </div>
        <div className="overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                {COLUNAS.map((c) => {
                  const ativa = c.coluna === coluna;
                  const proxima = ativa ? (direcao === "desc" ? "asc" : "desc") : c.coluna === "nome" || c.coluna === "unidade" ? "asc" : "desc";
                  const Seta = direcao === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <TableHead key={c.coluna} className={c.direita ? "text-right" : undefined} aria-sort={ativa ? (direcao === "asc" ? "ascending" : "descending") : undefined}>
                      <Link href={comQuery("/convenios", trocarParametros(query, { ordem: c.coluna, dir: proxima }))} className="inline-flex items-center gap-1 hover:underline">
                        {c.rotulo}
                        {ativa && <Seta className="size-3.5" aria-hidden />}
                      </Link>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordenadas.map((l) => (
                <TableRow key={l.convenio_id ?? l.nome}>
                  <TableCell className="font-medium">
                    {l.convenio_id !== null ? (
                      <Link href={comQuery(`/convenios/${l.convenio_id}`, trocarParametros(query, { ordem: null, dir: null }))} className="hover:underline">
                        {l.nome}
                      </Link>
                    ) : (
                      l.nome
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{rotuloDaUnidade(l.unidade)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.glosa)}</TableCell>
                  <TableCell className="text-right tabular-nums">{taxaDeGlosa(l.glosa, l.bruto)?.texto ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.recuperado)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.a_receber)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total ({linhas.length} convênios)</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(bruto)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(glosa)}</TableCell>
                <TableCell className="text-right tabular-nums">{taxa?.texto ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(soma("recuperado"))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(soma("a_receber"))}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          O produzido soma o mesmo que a tela de receita na aba. A glosa do ProDoctor não tem situação (em recurso ou
          perdida): a tela mostra o glosado e o recuperado. Tabela de preços e regras do convênio não têm fonte no Hub.
        </p>
      </section>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_receita");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Convênios</h1>
          <p className="mt-1 text-sm text-muted-foreground">Produção, glosa e a receber de cada convênio, do ProDoctor.</p>
        </div>
        <ControleDePeriodo hoje={hoje} />
      </header>
      <div>
        <AbasDeUnidade hoje={hoje} />
        <AvisoDeUnidade aba={selecao.aba} />
      </div>
      <Suspense key={`${selecao.mes}-${selecao.aba}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
        <Lista selecao={selecao} query={query} busca={endereco} />
      </Suspense>
    </div>
  );
}

export default function Convenios({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
