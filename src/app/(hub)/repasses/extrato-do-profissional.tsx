import Link from "next/link";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData as dataBr } from "@/dominio/formatar-data";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Aba } from "@/dominio/selecao";
import { chaveDoProfissional } from "@/medicos/ranking";
import { montarExtrato, observacaoDaLinha } from "@/repasses/extrato";
import { rotuloDaUnidade, unidadesComDebito } from "@/repasses/saldo";
import { Valor } from "./celulas";
import { lerARepassar, lerDemonstrativo, lerRecebedor, type LinhaDoRepasse } from "./dados";

/** O PDF do médico: a página `/extrato`, que abre a janela de impressão para salvar em PDF. */
export const linkDoPdf = (mes: string, profissionalId: number) => `/extrato?mes=${mes}&profissional=${profissionalId}&pdf=1`;

/**
 * O extrato de um profissional no mês (issue 49): resumo por convênio e cada procedimento, sem paciente. Esta é a visão da
 * clínica, com a parte da clínica em todas as linhas; o PDF, que vai ao médico, só a mostra onde ele a devolve. O
 * líquido é o da linha dele na tabela; em Todas, o débito anterior leva até o valor a pagar.
 */
export async function ExtratoDoProfissional({ mes, aba, l }: { mes: string; aba: Aba; l: LinhaDoRepasse }) {
  const [linhas, aRepassar, recebedor] = await Promise.all([
    lerDemonstrativo(mes, aba, l.profissional_id, l.profissional_id === null ? l.nome : null),
    lerARepassar(aba),
    l.profissional_id === null ? null : lerRecebedor(l.profissional_id),
  ]);
  const extrato = montarExtrato(linhas, mes);
  const semRepasse = aRepassar.find((a) => chaveDoProfissional(a.profissional_id, a.nome) === l.chave);
  const reais = (v: string) => <Valor centavos={arredondarParaCentavos(v)} />;
  return (
    <section aria-labelledby="titulo-extrato">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="titulo-extrato" className="font-heading text-2xl font-semibold">
          Extrato de {l.nome} em {rotuloDoMes(mes)}
        </h1>
        <div className="flex items-center gap-4 text-sm">
          {recebedor && (
            <Link href={linkDoPdf(mes, recebedor.id)} className="underline underline-offset-4" target="_blank">
              PDF para o médico
            </Link>
          )}
          {recebedor && recebedor.colegas > 0 && recebedor.documento && (
            <Link href={`/extrato?mes=${mes}&cnpj=${recebedor.documento}`} className="underline underline-offset-4" target="_blank">
              Extrato do CNPJ ({recebedor.colegas + 1} médicos)
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {linhas.length} {linhas.length === 1 ? "procedimento" : "procedimentos"} em {extrato.convenios.length}{" "}
        {extrato.convenios.length === 1 ? "convênio" : "convênios"}
        {extrato.antigos > 0 && ` · ${extrato.antigos} de atendimentos de meses anteriores`}
        {extrato.glosados > 0 && ` · ${extrato.glosados} com glosa`}
      </p>

      <h3 className="mt-4 text-sm font-semibold">Resumo por convênio</h3>
      <div className="mt-2 overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Convênio</TableHead>
              <TableHead className="text-right">Procedimentos</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-right">Imposto</TableHead>
              <TableHead className="text-right">Taxa administrativa</TableHead>
              <TableHead className="text-right">Parte do médico</TableHead>
              <TableHead className="text-right">Parte da clínica</TableHead>
              <TableHead className="text-right">No acerto</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {extrato.convenios.map((g) => (
              <TableRow key={g.convenio}>
                <TableCell className="min-w-48 whitespace-normal">
                  <a href={`#convenio-${encodeURIComponent(g.convenio)}`} className="underline-offset-4 hover:underline">{g.convenio}</a>
                </TableCell>
                <TableCell className="text-right tabular-nums">{g.linhas.length}</TableCell>
                <Valor centavos={g.valor} />
                <Valor centavos={g.imposto} />
                <Valor centavos={g.taxa} />
                <Valor centavos={g.parteMedico} />
                <Valor centavos={g.parteClinica} />
                <Valor centavos={g.noAcerto} forte />
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={7}>Líquido do mês</TableCell>
              <Valor centavos={extrato.total} forte />
            </TableRow>
            {l.saldo && l.saldo.anterior !== 0n && (
              <>
                {l.saldo.origem.map((o) => (
                  <TableRow key={`${o.mes}-${o.unidade}`} className="text-muted-foreground">
                    <TableCell colSpan={7} className="pl-6 whitespace-normal">
                      {rotuloDoMes(o.mes)}, {rotuloDaUnidade(o.unidade)}: {formatarCentavos(o.doMes)} no mês, débito de{" "}
                      {formatarCentavos(o.debitoDepois)} depois dele
                    </TableCell>
                    <TableCell />
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell colSpan={7}>Débito de meses anteriores</TableCell>
                  <Valor centavos={l.saldo.anterior} />
                </TableRow>
              </>
            )}
            {l.saldo && (
              <TableRow>
                <TableCell colSpan={7}>Valor a pagar</TableCell>
                <Valor centavos={l.saldo.aPagar} forte />
              </TableRow>
            )}
            {l.saldo &&
              l.saldo.porUnidade.length > 1 &&
              l.saldo.porUnidade.map((u) => (
                <TableRow key={`un-${u.unidade}`} className="text-muted-foreground">
                  <TableCell colSpan={7} className="pl-6">
                    {rotuloDaUnidade(u.unidade)}: cada unidade tem o próprio débito e o próprio título no Omie
                  </TableCell>
                  <Valor centavos={u.aPagar} />
                </TableRow>
              ))}
            {l.saldo && l.saldo.paraOProximo !== 0n && (
              <TableRow>
                <TableCell colSpan={7}>Débito para o próximo mês ({unidadesComDebito(l.saldo)})</TableCell>
                <Valor centavos={l.saldo.paraOProximo} />
              </TableRow>
            )}
          </TableFooter>
        </Table>
      </div>

      {semRepasse && (
        <p className="mt-2 text-sm text-muted-foreground">
          Ainda sem repasse no ProDoctor: {semRepasse.procedimentos}{" "}
          {semRepasse.procedimentos === 1 ? "procedimento" : "procedimentos"}, {formatarReais(semRepasse.bruto)} de valor bruto,
          desde {rotuloDoMes(semRepasse.mes_mais_antigo)}. Entram num mês seguinte, quando o lote for fechado; não fazem parte
          do valor a pagar.
        </p>
      )}

      <h3 className="mt-6 text-sm font-semibold">Procedimentos</h3>
      <div className="mt-2 overflow-x-auto rounded-[20px] bg-card px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Atendimento</TableHead>
              <TableHead>Procedimento</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-right">Imposto</TableHead>
              <TableHead className="text-right">Taxa adm.</TableHead>
              <TableHead className="text-right">Parte do médico</TableHead>
              <TableHead className="text-right">Parte da clínica</TableHead>
              <TableHead className="text-right">No acerto</TableHead>
            </TableRow>
          </TableHeader>
          {extrato.convenios.map((g) => (
            <TableBody key={g.convenio} id={`convenio-${encodeURIComponent(g.convenio)}`} className="scroll-mt-4">
              <TableRow className="bg-muted/50 font-medium">
                <TableCell colSpan={8} className="whitespace-normal">{g.convenio}</TableCell>
                <Valor centavos={g.noAcerto} forte />
              </TableRow>
              {g.linhas.map((p, i) => {
                const observacao = observacaoDaLinha(p);
                return (
                  <TableRow key={i}>
                    <TableCell className="tabular-nums">{dataBr(p.data)}</TableCell>
                    <TableCell className="min-w-56 whitespace-normal">
                      {p.procedimento}
                      {observacao && <span className="block text-xs text-muted-foreground">{observacao}</span>}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">{p.numero_repasse}</TableCell>
                    {reais(p.base_bruta)}
                    {reais(p.imposto)}
                    {reais(p.taxa)}
                    {reais(p.parte_medico)}
                    {reais(p.parte_clinica)}
                    {reais(p.valor_repassado)}
                  </TableRow>
                );
              })}
            </TableBody>
          ))}
        </Table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Valores calculados pelo ProDoctor. Taxa administrativa é o que sobra do valor depois do imposto e da parte do médico;
        negativa quando o médico recebe mais que isso. No acerto é o que entra no pagamento: nos convênios comuns, a parte do
        médico; quando ele recebeu direto do convênio (Unimed), é negativo e devolve a parte da clínica. O líquido soma os
        lotes do ProDoctor, cada um arredondado uma vez, então pode diferir em centavos da soma dos convênios. O nome do
        paciente só existe no ProDoctor.
      </p>
    </section>
  );
}
