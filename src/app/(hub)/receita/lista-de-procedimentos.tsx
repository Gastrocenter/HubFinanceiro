import Link from "next/link";
import { Download } from "lucide-react";
import { cn } from "cn";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  FILTROS_DE_GLOSA,
  comLista,
  faixaDaPagina,
  totalDePaginas,
  type FiltroDeGlosa,
  type LinhaDeProcedimento,
} from "@/receita/lista-de-procedimentos";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ROTULO: Record<FiltroDeGlosa, string> = { todos: "Todos", glosa: "Com glosa", recuperado: "Recuperados" };

/**
 * A lista de procedimentos do mês (issue 38): pílulas Todos, Com glosa e Recuperados, 50 por página, e a soma do filtro
 * inteiro no rodapé. Sem paciente (ADR-0005). Com "Com glosa", o rodapé soma toda a glosa do mês.
 */
export async function ListaDeProcedimentos({
  selecao,
  filtro,
  pagina,
  query,
}: {
  selecao: Selecao;
  filtro: FiltroDeGlosa;
  pagina: number;
  /** A query atual da tela, para os links manterem a seleção. */
  query: string;
}) {
  const { de, ate } = faixaDaPagina(pagina);
  const { data, error } = await criarClienteAdmin()
    .rpc("listar_procedimentos", { p_mes: selecao.mes, p_aba: selecao.aba, p_filtro: filtro })
    .range(de, ate);
  if (error) throw new Error(`procedimentos de ${selecao.mes}: ${error.message}`);
  const linhas = (data ?? []) as LinhaDeProcedimento[];
  const total = linhas[0];
  const paginas = totalDePaginas(total?.total_linhas ?? 0);
  const link = (mudanca: Parameters<typeof comLista>[1]) => {
    const q = comLista(query, mudanca);
    return q ? `/receita?${q}` : "/receita";
  };
  const exportar = comLista(query, { pagina: 1 });

  return (
    <section aria-labelledby="titulo-procedimentos" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-procedimentos" className="font-heading text-lg font-semibold">
          Procedimentos de {rotuloDoMes(selecao.mes)}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Filtro de glosa" className="flex flex-wrap gap-1.5">
            {FILTROS_DE_GLOSA.map((f) => (
              <Link
                key={f}
                href={link({ filtro: f })}
                aria-current={f === filtro ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-semibold",
                  f === filtro ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary",
                )}
              >
                {ROTULO[f]}
              </Link>
            ))}
          </nav>
          <a href={`/receita/exportar${exportar ? `?${exportar}` : ""}`} className={buttonVariants({ variant: "outline", size: "sm" })} download>
            <Download aria-hidden />
            Exportar
          </a>
        </div>
      </div>

      <div className="overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Procedimento</TableHead>
              <TableHead>Profissional</TableHead>
              <TableHead>Convênio</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-right">Glosa</TableHead>
              <TableHead className="text-right">Recuperado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  {pagina > 1 ? (
                    <Link href={link({ pagina: 1 })} className="underline">
                      Esta página não existe. Voltar à primeira.
                    </Link>
                  ) : (
                    `Nenhum procedimento ${filtro === "glosa" ? "com glosa " : filtro === "recuperado" ? "com valor recuperado " : ""}neste mês.`
                  )}
                </TableCell>
              </TableRow>
            ) : (
              linhas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap tabular-nums">{formatarData(l.data)}</TableCell>
                  <TableCell className="max-w-72 truncate" title={l.procedimento}>
                    {l.procedimento}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{l.profissional}</TableCell>
                  <TableCell className="whitespace-nowrap">{l.convenio}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.bruto)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", arredondarParaCentavos(l.glosa) !== 0n && "font-medium text-destructive")}>
                    {formatarReais(l.glosa)}
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", arredondarParaCentavos(l.recuperado) !== 0n && "font-medium text-success")}>
                    {formatarReais(l.recuperado)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          {total && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4}>
                  {total.total_linhas} {total.total_linhas === 1 ? "procedimento" : "procedimentos"} no filtro
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(total.total_bruto)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(total.total_glosa)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(total.total_recuperado)}</TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      {paginas > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-end gap-2 text-sm">
          <Link
            href={link({ pagina: pagina - 1 })}
            aria-disabled={pagina <= 1}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), pagina <= 1 && "pointer-events-none opacity-50")}
          >
            Anterior
          </Link>
          <span className="tabular-nums" aria-current="page">
            {Math.min(pagina, paginas)} / {paginas}
          </span>
          <Link
            href={link({ pagina: pagina + 1 })}
            aria-disabled={pagina >= paginas}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), pagina >= paginas && "pointer-events-none opacity-50")}
          >
            Próxima
          </Link>
        </nav>
      )}
    </section>
  );
}
