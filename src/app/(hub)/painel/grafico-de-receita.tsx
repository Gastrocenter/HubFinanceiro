import Link from "next/link";
import { arredondarParaCentavos, centavosParaDesenho, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, mudarSelecao, type Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROTULO_SEM_UNIDADE, liquidoEmCentavos } from "@/receita/totais-da-receita";
import { lerReceitaDoMes, lerReceitaPorMes, mesCorrente } from "./dados";
import { BarrasDeReceita, type BarraDeReceita } from "./barras-de-receita";

function Moldura({ children, descricao }: { children: React.ReactNode; descricao: React.ReactNode }) {
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-lg">Receita de produção por mês</CardTitle>
        <CardDescription>{descricao}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function GraficoCarregando() {
  return (
    <Moldura descricao="Carregando os últimos meses…">
      <Skeleton className="h-56 rounded-xl" />
    </Moldura>
  );
}

/** Só geometria (ADR-0004): centavos inteiros, e valor negativo desenha zero; o texto sai da soma exata. */
const altura = (valor: string) => Math.max(0, centavosParaDesenho(valor));

/**
 * Receita de produção por competência (bruto − glosa + recuperado) na aba da seleção (issue 20). Mede produção, não
 * dinheiro: fica embaixo do resultado. Na aba Todas, empilha por unidade do convênio, com "Sem unidade" à vista; as três
 * partes vêm do mesmo `resumo_receita` e somam o total. Clicar num mês abre a Receita no mesmo mês e na mesma aba.
 */
export async function GraficoDeReceita({ selecao, hoje, query }: { selecao: Selecao; hoje: string; query: string }) {
  const [meses, doMes, doComparado] = await Promise.all([
    lerReceitaPorMes(selecao.aba),
    lerReceitaDoMes(selecao.mes, selecao.aba),
    lerReceitaDoMes(selecao.comparar, selecao.aba),
  ]);
  if (meses.length === 0) {
    return (
      <Moldura descricao="A receita aparece aqui depois da primeira sincronização com o ProDoctor.">
        <div className="h-24" />
      </Moldura>
    );
  }
  const porUnidade = selecao.aba === "todas";
  const linkDoMes = (mes: string) => `/receita?${mudarSelecao(query, { mes }, hoje)}`;
  const barras: BarraDeReceita[] = meses.map((m) => ({
    mes: m.mes,
    rotulo: rotuloDoMes(m.mes),
    alturaTotal: altura(m.liquido),
    alturaStella: altura(m.porUnidade.stella),
    alturaSabin: altura(m.porUnidade.sabin),
    alturaSemUnidade: altura(m.porUnidade.semUnidade),
    texto: {
      total: formatarReais(m.liquido),
      stella: formatarReais(m.porUnidade.stella),
      sabin: formatarReais(m.porUnidade.sabin),
      semUnidade: formatarReais(m.porUnidade.semUnidade),
    },
    emAndamento: m.mes === mesCorrente(),
    escolhido: m.mes === selecao.mes,
    href: linkDoMes(m.mes),
  }));
  const emAndamento = barras.find((b) => b.emAndamento);
  const vsComparado = variacao(arredondarParaCentavos(doMes.liquido), liquidoEmCentavos(doComparado));

  return (
    <Moldura
      descricao={
        <>
          Bruto − glosa + recuperado, por competência, em{" "}
          {porUnidade ? "todas as unidades" : ROTULO_DA_ABA[selecao.aba]}. Mede produção, não dinheiro.
          {emAndamento ? ` ${emAndamento.rotulo} ainda está em andamento.` : ""} Clique num mês para abrir a Receita.
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={linkDoMes(selecao.mes)}
          className="rounded-md text-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {rotuloDoMes(selecao.mes)}:{" "}
          <span className="text-base font-semibold tabular-nums">{formatarReais(doMes.liquido)}</span>
        </Link>
        <LinhaDeVariacao
          v={vsComparado}
          contra={rotuloDoMes(selecao.comparar)}
          aviso={avisoDoMes(selecao.mes, mesCorrente())}
          superficie="cartao"
        />
      </div>

      <BarrasDeReceita barras={barras} porUnidade={porUnidade} />

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabela</summary>
        <div className="mt-3 overflow-x-auto rounded-2xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead className="text-right">Proced.</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Glosa</TableHead>
                {porUnidade && (
                  <>
                    <TableHead className="text-right">{ROTULO_DA_ABA.stella}</TableHead>
                    <TableHead className="text-right">{ROTULO_DA_ABA.sabin}</TableHead>
                    <TableHead className="text-right">{ROTULO_SEM_UNIDADE}</TableHead>
                  </>
                )}
                <TableHead className="text-right">Líquido</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meses.map((m, i) => (
                <TableRow key={m.mes}>
                  <TableCell>{barras[i].rotulo}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.procedimentos}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.glosa)}</TableCell>
                  {porUnidade && (
                    <>
                      <TableCell className="text-right tabular-nums">{barras[i].texto.stella}</TableCell>
                      <TableCell className="text-right tabular-nums">{barras[i].texto.sabin}</TableCell>
                      <TableCell className="text-right tabular-nums">{barras[i].texto.semUnidade}</TableCell>
                    </>
                  )}
                  <TableCell className="text-right tabular-nums">{barras[i].texto.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </details>
    </Moldura>
  );
}
