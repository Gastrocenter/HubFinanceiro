import { cn } from "cn";
import { compararValores } from "@/dominio/valor";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { ROTULO_DA_ABA, type Aba, type Selecao } from "@/dominio/selecao";
import { producaoPorProfissional } from "@/painel/dashboard";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlternarProducao } from "./alternar-producao";
import { Superficie } from "./bloco";
import { lerReceitaDoMes, lerRepasseDoMes, lerResultado, lerResumoDaReceita } from "./dados";

/** O que o perfil pode ver: cada grupo de colunas só para quem abre a tela dele. */
export type ColunasDaProducao = { receita: boolean; repasse: boolean; contas: boolean };

/** Quantos profissionais aparecem um a um; o resto vira uma linha somada. */
const PROFISSIONAIS = 8;

const NUMERO = "text-right tabular-nums";

type LinhaDaUnidade = {
  chave: string;
  nome: string;
  receita: Awaited<ReturnType<typeof lerReceitaDoMes>> | null;
  repasse: Awaited<ReturnType<typeof lerRepasseDoMes>> | null;
  resultado: Awaited<ReturnType<typeof lerResultado>> | null;
};

async function lerUnidade(mes: string, aba: Aba, colunas: ColunasDaProducao): Promise<Omit<LinhaDaUnidade, "chave" | "nome">> {
  const [receita, repasse, resultado] = await Promise.all([
    colunas.receita ? lerReceitaDoMes(mes, aba) : null,
    colunas.repasse ? lerRepasseDoMes(mes, aba) : null,
    colunas.contas ? lerResultado(mes, aba) : null,
  ]);
  return { receita, repasse, resultado };
}

/** As células de uma linha da tabela de unidades, na ordem dos grupos do cabeçalho. */
function Celulas({ linha, colunas }: { linha: LinhaDaUnidade; colunas: ColunasDaProducao }) {
  const { receita, repasse, resultado } = linha;
  return (
    <>
      {colunas.receita && receita && (
        <>
          <TableCell className={NUMERO}>{receita.procedimentos.toLocaleString("pt-BR")}</TableCell>
          <TableCell className={NUMERO}>{formatarReais(receita.bruto)}</TableCell>
          <TableCell className={NUMERO}>{formatarReais(receita.glosa)}</TableCell>
          <TableCell className={NUMERO}>{formatarReais(receita.liquido)}</TableCell>
        </>
      )}
      {colunas.repasse && repasse && <TableCell className={cn(NUMERO, "border-l")}>{formatarCentavos(repasse.centavos)}</TableCell>}
      {colunas.contas && resultado && (
        <>
          <TableCell className={cn(NUMERO, "border-l")}>{formatarReais(resultado.recebido)}</TableCell>
          <TableCell className={NUMERO}>{formatarReais(resultado.pago)}</TableCell>
          <TableCell
            className={cn(NUMERO, "font-semibold", compararValores(resultado.realizado, "0") < 0 && "text-destructive")}
          >
            {formatarReais(resultado.realizado)}
          </TableCell>
        </>
      )}
    </>
  );
}

/**
 * Tabela por unidade (aba Todas): Stella, Sabin e o total da aba Todas. As colunas ficam em grupos pelo regime — a
 * produção por competência, o repasse dos títulos do mês e o caixa pelo dia do pagamento —, porque um não se compara
 * com o outro. O total é o da aba Todas no banco, não a soma das linhas: inclui o convênio sem unidade e as contas fora
 * de Stella e Sabin, como diz a nota.
 */
async function TabelaPorUnidade({ selecao, colunas }: { selecao: Selecao; colunas: ColunasDaProducao }) {
  const [stella, sabin, total] = await Promise.all([
    lerUnidade(selecao.mes, "stella", colunas),
    lerUnidade(selecao.mes, "sabin", colunas),
    lerUnidade(selecao.mes, "todas", colunas),
  ]);
  const linhas: LinhaDaUnidade[] = [
    { chave: "stella", nome: ROTULO_DA_ABA.stella, ...stella },
    { chave: "sabin", nome: ROTULO_DA_ABA.sabin, ...sabin },
  ];
  return (
    <>
      <div className="overflow-x-auto rounded-xl border">
        <Table className="min-w-[44rem]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead />
              {colunas.receita && (
                <TableHead colSpan={4} className="text-center text-xs font-normal text-muted-foreground">
                  Produção · competência
                </TableHead>
              )}
              {colunas.repasse && (
                <TableHead className="border-l text-center text-xs font-normal text-muted-foreground">Repasse</TableHead>
              )}
              {colunas.contas && (
                <TableHead colSpan={3} className="border-l text-center text-xs font-normal text-muted-foreground">
                  Caixa
                </TableHead>
              )}
            </TableRow>
            <TableRow>
              <TableHead>Unidade</TableHead>
              {colunas.receita && (
                <>
                  <TableHead className="text-right">Proced.</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Glosa</TableHead>
                  <TableHead className="text-right">Líquido</TableHead>
                </>
              )}
              {colunas.repasse && <TableHead className="border-l text-right">Do mês</TableHead>}
              {colunas.contas && (
                <>
                  <TableHead className="border-l text-right">Recebido</TableHead>
                  <TableHead className="text-right">Pago</TableHead>
                  <TableHead className="text-right">Resultado</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((l) => (
              <TableRow key={l.chave}>
                <TableCell className="font-medium">{l.nome}</TableCell>
                <Celulas linha={l} colunas={colunas} />
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <Celulas linha={{ chave: "todas", nome: "Total", ...total }} colunas={colunas} />
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        O total é o da clínica inteira: inclui o convênio sem unidade e as contas que não são de Stella nem de Sabin, por
        isso pode passar da soma das duas linhas.
      </p>
    </>
  );
}

/** Os profissionais que mais produziram no mês (a mesma conta da tela de receita), o resto somado e o total. */
async function TabelaPorProfissional({ selecao }: { selecao: Selecao }) {
  const linhas = await lerResumoDaReceita(selecao.mes, selecao.aba);
  const total = linhas.find((l) => l.agrupamento === "total");
  const { maiores, outros } = producaoPorProfissional(
    linhas.filter((l) => l.agrupamento === "profissional"),
    PROFISSIONAIS,
  );
  if (maiores.length === 0) return <p className="text-sm text-muted-foreground">Nenhum procedimento neste mês.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table className="min-w-[32rem]">
        <TableHeader>
          <TableRow>
            <TableHead>Profissional</TableHead>
            <TableHead className="text-right">Proced.</TableHead>
            <TableHead className="text-right">Bruto</TableHead>
            <TableHead className="text-right">Glosa</TableHead>
            <TableHead className="text-right">Líquido</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {maiores.map((l, i) => (
            <TableRow key={l.id ?? `sem-de-para-${i}`}>
              <TableCell className="max-w-56 truncate font-medium">
                {l.nome}
                {l.id === null && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(sem de-para)</span>}
              </TableCell>
              <TableCell className={NUMERO}>{l.linhas.toLocaleString("pt-BR")}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(l.bruto)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(l.glosa)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(l.liquido)}</TableCell>
            </TableRow>
          ))}
          {outros && (
            <TableRow className="text-muted-foreground">
              <TableCell>
                Outros {outros.profissionais} {outros.profissionais === 1 ? "profissional" : "profissionais"}
              </TableCell>
              <TableCell className={NUMERO}>{outros.procedimentos.toLocaleString("pt-BR")}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(outros.bruto)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(outros.glosa)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(outros.liquido)}</TableCell>
            </TableRow>
          )}
        </TableBody>
        {total && (
          <TableFooter>
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <TableCell className={NUMERO}>{total.linhas.toLocaleString("pt-BR")}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(total.bruto)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(total.glosa)}</TableCell>
              <TableCell className={NUMERO}>{formatarReais(total.liquido)}</TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}

/**
 * Produção do mês (redesenho de 23/12/2026): por unidade (só na aba Todas, com o caixa ao lado) e por profissional
 * (competência, a mesma conta da tela de receita). Nenhum número novo: cada um é o da tela dona.
 */
export function Producao({ selecao, colunas }: { selecao: Selecao; colunas: ColunasDaProducao }) {
  const porUnidade = selecao.aba === "todas" ? <TabelaPorUnidade selecao={selecao} colunas={colunas} /> : null;
  const porProfissional = colunas.receita ? <TabelaPorProfissional selecao={selecao} /> : null;
  return (
    <Superficie>
      <AlternarProducao unidade={porUnidade} profissional={porProfissional} />
    </Superficie>
  );
}
