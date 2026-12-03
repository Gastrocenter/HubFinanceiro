import { cn } from "cn";
import { compararValores } from "@/dominio/valor";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, type Aba, type Selecao } from "@/dominio/selecao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerReceitaDoMes, lerRepasseDoMes, lerResultado } from "./dados";

/** O que o perfil pode ver: cada grupo de colunas só para quem abre a tela dele. */
export type ColunasDasUnidades = { receita: boolean; repasse: boolean; contas: boolean };

/**
 * "Unidades" do dashboard do finora: o mês de cada unidade numa linha. Produção e glosa vêm da receita (competência),
 * o repasse dos títulos do mês e recebido, pago e resultado do resultado do mês (caixa). Cada número é o mesmo da tela
 * de origem com a aba da unidade.
 */
export async function UnidadesDoMes({ selecao, colunas }: { selecao: Selecao; colunas: ColunasDasUnidades }) {
  const unidades: Exclude<Aba, "todas">[] = selecao.aba === "todas" ? ["stella", "sabin"] : [selecao.aba];
  const linhas = await Promise.all(
    unidades.map(async (aba) => {
      const [receita, repasse, resultado] = await Promise.all([
        colunas.receita ? lerReceitaDoMes(selecao.mes, aba) : null,
        colunas.repasse ? lerRepasseDoMes(selecao.mes, aba) : null,
        colunas.contas ? lerResultado(selecao.mes, aba) : null,
      ]);
      return { aba, receita, repasse, resultado };
    }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl font-medium">Unidades · {rotuloDoMes(selecao.mes)}</CardTitle>
        <CardDescription>
          {colunas.receita && "Produção e glosa por competência. "}
          {colunas.contas && "Recebido, pago e resultado pelo dia do pagamento, como no resultado acima."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unidade</TableHead>
              {colunas.receita && (
                <>
                  <TableHead className="text-right">Procedimentos</TableHead>
                  <TableHead className="text-right">Produzido</TableHead>
                  <TableHead className="text-right">Glosa</TableHead>
                </>
              )}
              {colunas.repasse && <TableHead className="text-right">Repasse</TableHead>}
              {colunas.contas && (
                <>
                  <TableHead className="text-right">Recebido</TableHead>
                  <TableHead className="text-right">Pago</TableHead>
                  <TableHead className="text-right">Resultado</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map(({ aba, receita, repasse, resultado }) => (
              <TableRow key={aba}>
                <TableCell className="font-semibold">{ROTULO_DA_ABA[aba]}</TableCell>
                {receita && (
                  <>
                    <TableCell className="text-right tabular-nums">{receita.procedimentos.toLocaleString("pt-BR")}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(receita.bruto)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(receita.glosa)}</TableCell>
                  </>
                )}
                {repasse && <TableCell className="text-right tabular-nums">{formatarCentavos(repasse.centavos)}</TableCell>}
                {resultado && (
                  <>
                    <TableCell className="text-right tabular-nums">{formatarReais(resultado.recebido)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(resultado.pago)}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        compararValores(resultado.realizado, "0") < 0 ? "text-destructive" : "text-success",
                      )}
                    >
                      {formatarReais(resultado.realizado)}
                    </TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
