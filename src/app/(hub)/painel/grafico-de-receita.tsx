import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerReceitaPorMes, mesCorrente } from "./dados";
import { BarrasDeReceita, type BarraDeReceita } from "./barras-de-receita";

function Moldura({ children, descricao }: { children: React.ReactNode; descricao: string }) {
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-lg">Receita líquida por mês</CardTitle>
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

/**
 * Receita líquida dos últimos meses. A soma é exata no banco; o gráfico recebe o valor em reais só para a altura da
 * barra (centavos inteiros), e o texto do tooltip e dos rótulos vem formatado daqui, da soma exata (ADR-0004).
 */
export async function GraficoDeReceita() {
  const meses = await lerReceitaPorMes();
  if (meses.length === 0) {
    return (
      <Moldura descricao="A receita aparece aqui depois da primeira sincronização com o ProDoctor.">
        <div className="h-24" />
      </Moldura>
    );
  }
  const emAndamento = meses.at(-1)?.mes === mesCorrente() ? meses.at(-1)?.mes : undefined;
  const barras: BarraDeReceita[] = meses.map((m) => ({
    mes: m.mes,
    rotulo: rotuloDoMes(m.mes),
    // Só geometria (ADR-0004): centavos inteiros, e líquido negativo desenha barra zerada; o texto sai da soma exata.
    altura: Math.max(0, Number(arredondarParaCentavos(m.liquido))),
    texto: formatarReais(m.liquido),
    emAndamento: m.mes === emAndamento,
    href: `/receita?mes=${m.mes}`,
  }));

  return (
    <Moldura
      descricao={`Bruto − glosa + recuperado, nos últimos ${meses.length} meses com receita.${
        emAndamento ? ` ${rotuloDoMes(emAndamento)} ainda está em andamento.` : ""
      } Clique numa barra para abrir o mês.`}
    >
      <BarrasDeReceita barras={barras} />

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabela</summary>
        <div className="mt-3 overflow-hidden rounded-2xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead className="text-right">Proced.</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Glosa</TableHead>
                <TableHead className="text-right">Líquido</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meses.map((m) => (
                <TableRow key={m.mes}>
                  <TableCell>{rotuloDoMes(m.mes)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.procedimentos}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.glosa)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.liquido)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </details>
    </Moldura>
  );
}
