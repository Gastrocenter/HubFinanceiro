import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "cn";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type ColunaDeNumeros<L> = {
  id: string;
  rotulo: string;
  /** Valor ou contagem: à direita, com números tabulares e sem quebrar linha. O texto quebra, em vez de cortar. */
  numero?: boolean;
  celula: (linha: L) => React.ReactNode;
  /** O lugar no cartão do celular. Sem dizer, a primeira coluna é o título e as outras são dados. */
  noCartao?: "titulo" | "legenda" | "destaque" | "dado" | "acao";
  /** O cabeçalho ordena por esta coluna (com `ordenacao`). */
  ordena?: boolean;
  className?: string;
};

/** Uma linha de soma no rodapé. As colunas sem valor antes da primeira soma ficam com o rótulo. */
export type SomaDaTabela = { chave: string; rotulo: React.ReactNode; valores: Record<string, React.ReactNode> };

type Ordenacao = { caminho: string; query: string; coluna: string; direcao: "asc" | "desc" };

/** Zero ou sem valor: apagado na tabela, para o que tem valor saltar à vista, e fora do cartão, para ele ficar curto. */
const semValor = (v: React.ReactNode) => typeof v === "string" && /^(—|0|R\$\s?0,00|0(,0+)?%)$/.test(v);

/** O endereço que ordena por uma coluna. Primeiro clique: texto em ordem alfabética, número do maior para o menor. */
function linkDaOrdem<L>({ caminho, query, coluna, direcao }: Ordenacao, c: ColunaDeNumeros<L>, alternar: boolean) {
  const ativa = c.id === coluna;
  const dir = ativa && alternar ? (direcao === "desc" ? "asc" : "desc") : c.numero ? "desc" : "asc";
  return comQuery(caminho, trocarParametros(query, { ordem: c.id, dir }));
}

/**
 * A tabela dos painéis (`docs/padrao-de-telas.md`): vem pronta do servidor, com ordenação no endereço e as somas no
 * rodapé. No celular cada linha vira um cartão. Lista com busca, seleção ou ação por linha usa `DataTable`.
 */
export function TabelaDeNumeros<L>({
  colunas,
  linhas,
  chave,
  somas = [],
  ordenacao,
  vazio = "Nenhum registro.",
  moldura = true,
}: {
  colunas: ColunaDeNumeros<L>[];
  linhas: readonly L[];
  chave: (linha: L, indice: number) => string | number;
  somas?: SomaDaTabela[];
  ordenacao?: Ordenacao;
  vazio?: React.ReactNode;
  /** `false` quando a tabela já está dentro de um painel. */
  moldura?: boolean;
}) {
  const lugar = (c: ColunaDeNumeros<L>, i: number) => c.noCartao ?? (i === 0 ? "titulo" : "dado");
  const noLugar = (qual: string) => colunas.filter((c, i) => lugar(c, i) === qual);
  const [titulos, legendas, destaques, dados, acoes] = ["titulo", "legenda", "destaque", "dado", "acao"].map(noLugar);
  const cartao = cn("rounded-2xl p-3 text-sm", moldura ? "bg-card" : "border");
  const ordenaveis = ordenacao ? colunas.filter((c) => c.ordena) : [];

  /** O corpo de um cartão: título, destaque e ação em cima, os dados em duas colunas embaixo. */
  const corpoDoCartao = (titulo: React.ReactNode, valor: (c: ColunaDeNumeros<L>) => React.ReactNode, legenda?: React.ReactNode) => {
    const comValor = dados.flatMap((c) => {
      const v = valor(c);
      return v == null || semValor(v) ? [] : [{ id: c.id, rotulo: c.rotulo, valor: v }];
    });
    return (
      <>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 font-medium">
            {titulo}
            {legenda && <div className="text-xs font-normal text-muted-foreground">{legenda}</div>}
          </div>
          <div className="ml-auto shrink-0 text-right font-semibold tabular-nums">
            {destaques.map((c) => (
              <div key={c.id}>{valor(c)}</div>
            ))}
          </div>
          {acoes.map((c) => (
            <div key={c.id} className="-mt-1 -ml-2 shrink-0 empty:hidden">
              {valor(c)}
            </div>
          ))}
        </div>
        {comValor.length > 0 && (
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
            {comValor.map((c) => (
              <div key={c.id} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{c.rotulo}</dt>
                <dd className="tabular-nums">{c.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </>
    );
  };

  return (
    <div className="min-w-0">
      {ordenacao && ordenaveis.length > 0 && linhas.length > 0 && (
        <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground sm:hidden">
          <span aria-hidden>Ordenar por</span>
          <FiltroNoEndereco
            rotulo="Ordenar por"
            atual={ordenacao.coluna}
            opcoes={ordenaveis.map((c) => ({ valor: c.id, rotulo: c.rotulo, href: linkDaOrdem(ordenacao, c, false) }))}
          />
        </div>
      )}

      <ul className="flex flex-col gap-2 sm:hidden">
        {linhas.length === 0 && <li className={cn(cartao, "py-6 text-center text-muted-foreground")}>{vazio}</li>}
        {linhas.map((l, i) => (
          <li key={chave(l, i)} className={cartao}>
            {corpoDoCartao(
              titulos.map((c) => <div key={c.id}>{c.celula(l)}</div>),
              (c) => c.celula(l),
              legendas.length > 0 ? legendas.map((c) => <div key={c.id}>{c.celula(l)}</div>) : undefined,
            )}
          </li>
        ))}
        {somas.map((s) => (
          <li key={s.chave} className={cn(cartao, "bg-muted/60")}>
            {corpoDoCartao(s.rotulo, (c) => s.valores[c.id])}
          </li>
        ))}
      </ul>

      <div className={cn("hidden sm:block", moldura && "overflow-hidden rounded-[20px] bg-card px-1")}>
        <Table>
          <TableHeader>
            <TableRow>
              {colunas.map((c) => {
                const ativa = ordenacao?.coluna === c.id;
                const Seta = ordenacao?.direcao === "asc" ? ArrowUp : ArrowDown;
                return (
                  <TableHead
                    key={c.id}
                    className={cn(c.numero && "text-right")}
                    aria-sort={ativa ? (ordenacao?.direcao === "asc" ? "ascending" : "descending") : undefined}
                  >
                    {ordenacao && c.ordena ? (
                      <Link
                        href={linkDaOrdem(ordenacao, c, true)}
                        scroll={false}
                        className="inline-flex items-center gap-1 rounded outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {c.rotulo}
                        {ativa && <Seta className="size-3.5" aria-hidden />}
                      </Link>
                    ) : (
                      c.rotulo
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colunas.length} className="h-24 text-center whitespace-normal text-muted-foreground">
                  {vazio}
                </TableCell>
              </TableRow>
            ) : (
              linhas.map((l, i) => (
                <TableRow key={chave(l, i)}>
                  {colunas.map((c, j) => {
                    const valor = c.celula(l);
                    return (
                      <TableCell
                        key={c.id}
                        className={cn(
                          c.numero ? "text-right tabular-nums" : "whitespace-normal",
                          j === 0 && !c.numero && "font-medium",
                          c.className,
                          c.numero && semValor(valor) && "text-muted-foreground",
                        )}
                      >
                        {valor}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
          {somas.length > 0 && (
            <TableFooter>
              {somas.map((s) => {
                const primeira = colunas.findIndex((c) => s.valores[c.id] !== undefined);
                const doRotulo = primeira < 1 ? 1 : primeira;
                return (
                  <TableRow key={s.chave}>
                    <TableCell colSpan={doRotulo} className="whitespace-normal">
                      {s.rotulo}
                    </TableCell>
                    {colunas.slice(doRotulo).map((c) => (
                      <TableCell key={c.id} className={cn(c.numero && "text-right tabular-nums")}>
                        {s.valores[c.id]}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableFooter>
          )}
        </Table>
      </div>
    </div>
  );
}
