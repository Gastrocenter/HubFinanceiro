import { Suspense } from "react";
import Link from "next/link";
import { cn } from "cn";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { formatarData as dataBr } from "@/dominio/formatar-data";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, lerSelecao, mudarSelecao, paraQuery, primeiro, type Aba, type Busca } from "@/dominio/selecao";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { MesSemDados } from "@/components/mes-sem-dados";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AlertTriangle, CalendarClock, CircleCheck, CircleMinus, Download, HandCoins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { rotuloDaUnidade, totalAnterior, totalAPagar, totalParaOProximo, unidadesComDebito, type SaldoDoProfissional } from "@/repasses/saldo";
import {
  ROTULO_DA_SITUACAO,
  totaisPorSituacao,
  type SituacaoDoRepasse,
} from "@/repasses/situacao";
import { montarExtrato, observacaoDaLinha } from "@/repasses/extrato";
import { chaveDoProfissional } from "@/medicos/ranking";
import { lerARepassar, lerDemonstrativo, lerRecebedor, lerRepassePorProfissional, lerResumoDeRepasses, lerSaldosDoMes, lerTitulosComSituacao, type LinhaDoRepasse } from "./dados";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status, type Tom } from "@/components/status";
import { Vazio } from "@/components/vazio";

const TOM_DA_SITUACAO: Record<SituacaoDoRepasse | "parcial", Tom> = { pago: "sucesso", a_pagar: "info", sem_conta: "atencao", desconto: "neutro", parcial: "neutro" };

function EtiquetaDeSituacao({ situacao }: { situacao: SituacaoDoRepasse | "parcial" | null }) {
  if (situacao === null) return null;
  return <Status tom={TOM_DA_SITUACAO[situacao]}>{situacao === "parcial" ? "Parcial" : ROTULO_DA_SITUACAO[situacao]}</Status>;
}

/** O link do demonstrativo em CSV: pelo cadastro, ou pelo nome de origem de quem não tem de-para. */
function linkDoDemonstrativo(mes: string, aba: Aba, l: { profissional_id: number | null; nome: string }) {
  const busca = new URLSearchParams({ mes, aba });
  if (l.profissional_id !== null) busca.set("profissional", String(l.profissional_id));
  else busca.set("nome", l.nome);
  return `/repasses/demonstrativo?${busca}`;
}

function Nome({ nome, id, ehMedico }: { nome: string; id: number | null; ehMedico: boolean | null }) {
  return (
    <>
      {nome}
      {id === null && <Status tom="erro" className="ml-2" title="Sem profissional no de-para">sem de-para</Status>}
      {ehMedico === false && <Status tom="neutro" className="ml-2">não é médico</Status>}
    </>
  );
}

/**
 * O débito de um profissional, por unidade: cada unidade é uma empresa (CNPJ e app do Omie próprios) e o débito de uma
 * não abate a outra. Sem débito, um traço, para os poucos que têm saltarem à vista.
 */
function Debito({ saldo, campo }: { saldo: SaldoDoProfissional | null; campo: "anterior" | "paraOProximo" }) {
  const partes = (saldo?.porUnidade ?? []).filter((u) => u[campo] !== 0n);
  return (
    <TableCell className={cn("text-right tabular-nums", partes.length === 0 ? "text-muted-foreground" : "text-destructive")}>
      {partes.length === 0
        ? "—"
        : partes.map((u) => (
            <div key={u.unidade ?? "sem"} className="whitespace-nowrap">
              {formatarCentavos(u[campo])} <span className="text-xs text-muted-foreground">{rotuloDaUnidade(u.unidade)}</span>
            </div>
          ))}
    </TableCell>
  );
}

/** Uma célula de dinheiro: zero apagado e negativo em destaque, para o desconto e o débito saltarem à vista. */
function Valor({ centavos, forte, href, rotulo }: { centavos: bigint; forte?: boolean; href?: string; rotulo?: string }) {
  return (
    <TableCell
      className={cn(
        "text-right tabular-nums",
        centavos < 0n && "text-destructive",
        centavos === 0n && "text-muted-foreground",
        forte && "font-semibold",
      )}
    >
      {href ? (
        <Link href={href} className="underline underline-offset-4" aria-label={`${rotulo}: ${formatarCentavos(centavos)}`}>
          {formatarCentavos(centavos)}
        </Link>
      ) : (
        formatarCentavos(centavos)
      )}
    </TableCell>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_repasse");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes: pedido, aba } = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  const db = criarClienteAdmin();
  const { data: meses, error: e1 } = await db.rpc("meses_com_repasse");
  if (e1) throw new Error(e1.message);
  const disponiveis = (meses ?? []) as string[];
  // O mês vem do controle comum (issue 12); mês sem lote mostra o vazio com o atalho para o último que tem.
  const mes = disponiveis.includes(pedido) ? pedido : undefined;
  const ultimo = disponiveis[0];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Repasse médico</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Lotes do ProDoctor pela data do repasse. Um título por profissional e lote, com o valor calculado pelo ProDoctor e
            arredondado uma vez no total do título. Numa aba de unidade, o título entra só com os convênios dela.
            Na Unimed o honorário vai direto ao médico, então o lote entra como desconto: é a parte da clínica.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ControleDePeriodo hoje={hoje} />
          {mes && (
            <a href={`/repasses/exportar${query ? `?${query}` : ""}`} className={buttonVariants({ variant: "outline" })} download>
              <Download aria-hidden />
              Exportar
            </a>
          )}
        </div>
      </header>
      <div>
        <AbasDeUnidade hoje={hoje} />
        <AvisoDeUnidade aba={aba} />
      </div>

      {mes ? (
        <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={2} />}>
          <RepasseDoMes mes={mes} aba={aba} query={query} aberto={primeiro(endereco, "extrato") ?? null} />
        </Suspense>
      ) : ultimo ? (
        <MesSemDados
          titulo={`Nenhum lote de repasse em ${rotuloDoMes(pedido)}`}
          descricao="O ProDoctor ainda não tem repasse com data neste mês."
          ultimo={ultimo}
          href={`/repasses?${mudarSelecao(query, { mes: ultimo }, hoje)}`}
          oQue="repasse"
        />
      ) : (
        <Vazio titulo="Ainda não há repasse sincronizado" descricao="Os lotes de repasse aparecem aqui depois da sincronização com o ProDoctor." />
      )}

      <Suspense fallback={<Skeleton className="h-48 rounded-[20px]" />}>
        <ARepassarAgora aba={aba} />
      </Suspense>
    </div>
  );
}

/**
 * O mês de repasse no layout do finora (issue 37): líquido, pago, a pagar, sem conta e a descontar; a tabela por
 * profissional com o desconto, o débito entre meses (issue 44), a situação e o demonstrativo; por unidade (em Todas) e
 * os títulos. Clicar no valor de um profissional abre o extrato dele (`?extrato=`, issue 49).
 */
async function RepasseDoMes({ mes, aba, query, aberto }: { mes: string; aba: Aba; query: string; aberto: string | null }) {
  const [linhas, titulos, profissionais, saldos] = await Promise.all([
    lerResumoDeRepasses(mes, aba),
    lerTitulosComSituacao(mes, aba),
    lerRepassePorProfissional(mes, aba),
    // O acerto com o médico é um só: o débito entre meses só aparece em Todas.
    aba === "todas" ? lerSaldosDoMes(mes) : null,
  ]);
  const total = linhas.find((l) => l.agrupamento === "total");
  // A ordem (maior valor primeiro) vem do banco, em numeric exato.
  const unidades = linhas.filter((l) => l.agrupamento === "unidade");
  const situacoes = totaisPorSituacao(titulos);
  const aRepassar = situacoes.liquido - situacoes.desconto;
  const doExtrato = aberto === null ? undefined : profissionais.find((l) => l.chave === aberto);
  // Quem só tem débito anterior não tem procedimento no mês: não há o que abrir.
  const abrir = (l: LinhaDoRepasse) =>
    l.titulos > 0
      ? { href: `${comQuery("/repasses", trocarParametros(query, { extrato: l.chave }))}#extrato`, rotulo: `Abrir o extrato de ${l.nome}` }
      : {};
  const semLigacao = situacoes.sem_conta === aRepassar && aRepassar > 0n;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <BlocoDoMes fundo="escuro" titulo="Líquido do mês" Icone={HandCoins} valor={formatarCentavos(situacoes.liquido)}>
          {total?.titulos ?? 0} títulos · {total?.linhas ?? 0} procedimentos
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Pago" Icone={CircleCheck} valor={formatarCentavos(situacoes.pago)}>
          Lotes com todas as contas a pagar baixadas
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="A pagar" Icone={CalendarClock} valor={formatarCentavos(situacoes.a_pagar)}>
          Lotes com conta a pagar em aberto
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Sem conta" Icone={AlertTriangle} valor={formatarCentavos(situacoes.sem_conta)}>
          Lotes sem conta a pagar ligada no ProDoctor
        </BlocoDoMes>
        <BlocoDoMes fundo="oliva" titulo="Desconto Unimed" Icone={CircleMinus} valor={formatarCentavos(situacoes.desconto)}>
          Parte da clínica no que o médico recebeu direto do convênio
        </BlocoDoMes>
      </div>
      {semLigacao && (
        <p className="-mt-2 text-sm text-muted-foreground">
          Nenhuma conta a pagar do ProDoctor traz o número do lote, então todo título aparece como sem conta. O pago e o a
          pagar passam a aparecer sozinhos quando o ProDoctor preencher esse número, ou quando o repasse for enviado ao Omie.
        </p>
      )}

      <section aria-labelledby="titulo-por-profissional">
        <h2 id="titulo-por-profissional" className="font-heading text-lg font-semibold">
          Por profissional em {rotuloDoMes(mes)}
        </h2>
        <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Profissional</TableHead>
                <TableHead className="text-right">Títulos</TableHead>
                <TableHead className="text-right">Proced.</TableHead>
                <TableHead className="text-right">Repasse do mês</TableHead>
                <TableHead className="text-right">Desconto Unimed</TableHead>
                {saldos ? (
                  <>
                    <TableHead className="text-right">Débito anterior</TableHead>
                    <TableHead className="text-right">Valor a pagar</TableHead>
                    <TableHead className="text-right">Fica p/ próximo mês</TableHead>
                  </>
                ) : (
                  <TableHead className="text-right">Líquido do mês</TableHead>
                )}
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">Demonstrativo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profissionais.map((l) => (
                <TableRow key={l.chave}>
                  <TableCell>
                    <Nome nome={l.nome} id={l.profissional_id} ehMedico={l.eh_medico} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{l.titulos}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.linhas}</TableCell>
                  <Valor centavos={l.aRepassar} />
                  <Valor centavos={l.desconto} />
                  {saldos ? (
                    <>
                      <Debito saldo={l.saldo} campo="anterior" />
                      <Valor centavos={l.saldo?.aPagar ?? 0n} forte {...abrir(l)} />
                      <Debito saldo={l.saldo} campo="paraOProximo" />
                    </>
                  ) : (
                    <Valor centavos={l.aRepassar + l.desconto} forte {...abrir(l)} />
                  )}
                  <TableCell>
                    <EtiquetaDeSituacao situacao={l.situacao} />
                  </TableCell>
                  <TableCell className="text-right">
                    {l.titulos > 0 && (
                      <a href={linkDoDemonstrativo(mes, aba, l)} className="text-sm underline" download>
                        CSV
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {total && (
              <TableFooter>
                <TableRow>
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{total.titulos}</TableCell>
                  <TableCell className="text-right tabular-nums">{total.linhas}</TableCell>
                  <Valor centavos={aRepassar} />
                  <Valor centavos={situacoes.desconto} />
                  {saldos ? (
                    <>
                      <Valor centavos={totalAnterior(saldos)} />
                      <Valor centavos={totalAPagar(saldos)} />
                      <Valor centavos={totalParaOProximo(saldos)} />
                    </>
                  ) : (
                    <Valor centavos={situacoes.liquido} />
                  )}
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Clique no valor de um profissional para ver cada procedimento.{" "}
          {saldos
            ? "Quando o desconto da Unimed passa do que o médico tem a receber numa unidade, o débito fica para os meses seguintes, naquela unidade: Stella e Sabin são empresas diferentes, e o débito de uma não abate o repasse da outra. O débito é contado desde o primeiro mês de repasse do Hub; um acerto feito por fora não aparece aqui."
            : "O débito que passa de um mês para o outro aparece na aba Todas, com a unidade de cada um."}
        </p>
      </section>

      {doExtrato && doExtrato.titulos > 0 && (
        <Suspense key={doExtrato.chave} fallback={<Skeleton className="h-64 rounded-[20px]" />}>
          <ExtratoDoProfissional mes={mes} aba={aba} l={doExtrato} fechar={comQuery("/repasses", trocarParametros(query, { extrato: null }))} />
        </Suspense>
      )}

      {/* Só em Todas (o banco só devolve aí): numa aba de unidade seria uma linha só. */}
      {unidades.length > 0 && (
        <section aria-labelledby="titulo-por-unidade">
          <h2 id="titulo-por-unidade" className="font-heading text-lg font-semibold">Por unidade do convênio</h2>
          <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unidade</TableHead>
                  <TableHead className="text-right">Títulos</TableHead>
                  <TableHead className="text-right">Proced.</TableHead>
                  <TableHead className="text-right">Líquido do mês</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unidades.map((l) => (
                  <TableRow key={l.nome}>
                    <TableCell>{l.nome}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.titulos}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.linhas}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarCentavos(l.total_centavos)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Um lote com convênios das duas unidades conta nas duas, cada uma com a sua parte.
          </p>
        </section>
      )}

      <section aria-labelledby="titulo-titulos">
        <h2 id="titulo-titulos" className="font-heading text-lg font-semibold">Títulos por profissional e lote</h2>
        <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Lote</TableHead>
                <TableHead>Profissional</TableHead>
                <TableHead className="text-right">Proced.</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {titulos.map((l, i) => (
                <TableRow key={i}>
                  <TableCell className="tabular-nums">{dataBr(l.data_repasse)}</TableCell>
                  <TableCell className="tabular-nums">{l.numero_repasse}</TableCell>
                  <TableCell>{l.nome}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.linhas}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarCentavos(l.total_centavos)}</TableCell>
                  <TableCell>
                    <EtiquetaDeSituacao situacao={l.situacao} />
                    {l.pagoEm && <span className="ml-2 text-xs text-muted-foreground">em {dataBr(l.pagoEm)}</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </>
  );
}

/**
 * O extrato de um profissional no mês (issue 49): resumo por convênio e cada procedimento, sem paciente. Esta é a visão do
 * financeiro, com a parte da clínica em todas as linhas; o CSV, que vai ao médico, só a mostra onde ele a devolve. O
 * líquido é o da linha dele na tabela; em Todas, o débito anterior leva até o valor a pagar.
 */
async function ExtratoDoProfissional({ mes, aba, l, fechar }: { mes: string; aba: Aba; l: LinhaDoRepasse; fechar: string }) {
  const [linhas, aRepassar, recebedor] = await Promise.all([
    lerDemonstrativo(mes, aba, l.profissional_id, l.profissional_id === null ? l.nome : null),
    lerARepassar(aba),
    l.profissional_id === null ? null : lerRecebedor(l.profissional_id),
  ]);
  const extrato = montarExtrato(linhas, mes);
  const semRepasse = aRepassar.find((a) => chaveDoProfissional(a.profissional_id, a.nome) === l.chave);
  const reais = (v: string) => <Valor centavos={arredondarParaCentavos(v)} />;
  return (
    <section id="extrato" aria-labelledby="titulo-extrato" className="scroll-mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-extrato" className="font-heading text-lg font-semibold">
          Extrato de {l.nome} em {rotuloDoMes(mes)}
        </h2>
        <div className="flex items-center gap-4 text-sm">
          {recebedor && (
            <Link href={`/extrato?mes=${mes}&profissional=${recebedor.id}`} className="underline underline-offset-4" target="_blank">
              Versão para o médico
            </Link>
          )}
          {recebedor && recebedor.colegas > 0 && recebedor.documento && (
            <Link href={`/extrato?mes=${mes}&cnpj=${recebedor.documento}`} className="underline underline-offset-4" target="_blank">
              Extrato do CNPJ ({recebedor.colegas + 1} médicos)
            </Link>
          )}
          <a href={linkDoDemonstrativo(mes, aba, l)} className="underline underline-offset-4" download>Baixar CSV</a>
          <Link href={fechar} className="underline underline-offset-4" scroll={false}>Fechar</Link>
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

async function ARepassarAgora({ aba }: { aba: Aba }) {
  const pendentes = await lerARepassar(aba);
  return (
    <section aria-labelledby="titulo-a-repassar">
      <h2 id="titulo-a-repassar" className="font-heading text-lg font-semibold">A repassar</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Procedimentos que a clínica já realizou, mas que ainda não entraram em nenhum lote de repasse no ProDoctor (fora os
        marcados &quot;não repassar&quot;). O valor mostrado é o bruto do procedimento: o Hub não calcula quanto cada médico
        recebe. O lote é fechado no ProDoctor; depois da próxima sincronização, o procedimento sai desta lista.
      </p>
      {pendentes.length === 0 ? (
        <Vazio icone={CircleCheck} titulo="Nada a repassar" descricao="Todo procedimento do Hub já tem repasse no ProDoctor." />
      ) : (
        <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Profissional</TableHead>
                <TableHead className="text-right">Proced.</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Desde</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendentes.map((l, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Nome nome={l.nome || "Sem profissional"} id={l.profissional_id} ehMedico={l.eh_medico} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{l.procedimentos}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rotuloDoMes(l.mes_mais_antigo)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

export default function Repasses({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={3} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
