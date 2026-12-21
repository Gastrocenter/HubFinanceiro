import { Suspense } from "react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarDataHora } from "@/dominio/formatar-data";
import { temPermissao } from "@/dominio/permissoes";
import { lerRepasseNoOmie, rotuloDoApp, type RepasseNoOmie } from "@/omie/aprovacao";
import { carregarSessao, exigirAcesso } from "@/lib/sessao";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { hojeEmSaoPaulo, lerSelecao, mudarSelecao, paraQuery, primeiro, type Aba, type Busca } from "@/dominio/selecao";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { MesSemDados } from "@/components/mes-sem-dados";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AlertTriangle, CalendarClock, ChartColumn, CircleCheck, CircleMinus, Download, FileText, HandCoins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { totalAnterior, totalAPagar, totalParaOProximo } from "@/repasses/saldo";
import { ROTULO_DA_SITUACAO, totaisPorSituacao, type SituacaoDoRepasse } from "@/repasses/situacao";
import {
  lerRepassePorProfissional,
  lerRepassesNoOmie,
  lerResumoDeRepasses,
  lerSaldosDoMes,
  lerTitulosComSituacao,
  type LinhaDoRepasse,
} from "./dados";
import { EstadoNoOmie, type RepasseNaLinha } from "./estado-no-omie";
import { Debito, Nome, Valor } from "./celulas";
import { linkDoPdf } from "./extrato-do-profissional";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status, type Tom } from "@/components/status";
import { Vazio } from "@/components/vazio";

const TOM_DA_SITUACAO: Record<SituacaoDoRepasse | "parcial", Tom> = { pago: "sucesso", a_pagar: "info", sem_conta: "atencao", desconto: "neutro", parcial: "neutro" };

function EtiquetaDeSituacao({ situacao }: { situacao: SituacaoDoRepasse | "parcial" | null }) {
  if (situacao === null) return null;
  return <Status tom={TOM_DA_SITUACAO[situacao]}>{situacao === "parcial" ? "Parcial" : ROTULO_DA_SITUACAO[situacao]}</Status>;
}

/** O repasse no Omie pronto para a linha: o estado, o valor exato e quem decidiu por último. */
function naLinha(r: RepasseNoOmie, nomes: Map<string, string>): RepasseNaLinha {
  const quem = (r.decidido_por && nomes.get(r.decidido_por)) ?? "alguém";
  const quando = r.decidido_em ? ` em ${formatarDataHora(r.decidido_em)}` : "";
  return {
    chave: r.chave,
    unidade: rotuloDoApp(r.unidade),
    valor: r.valor,
    valorTexto: formatarReais(r.valor),
    leitura: lerRepasseNoOmie(r),
    decisao: r.decisao === "aprovado" ? `Aprovado por ${quem}${quando}` : r.decisao === "devolvido" ? `Devolvido por ${quem}${quando}` : null,
  };
}

/** O extrato da clínica, numa aba nova: pelo cadastro, ou pelo nome de origem de quem não tem de-para. */
function linkDoExtrato(mes: string, aba: Aba, l: LinhaDoRepasse) {
  return `/repasses/extrato?${new URLSearchParams({ mes, aba, chave: l.chave })}`;
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_repasse");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes: pedido, aba } = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  // Os blocos do mês e a tabela por unidade são opcionais (`?resumo=1`): a tela abre só com a tabela dos médicos.
  const resumo = primeiro(endereco, "resumo") === "1";
  const alternarResumo = new URLSearchParams(query);
  if (resumo) alternarResumo.delete("resumo");
  else alternarResumo.set("resumo", "1");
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
            Lotes do ProDoctor pela data do repasse, com o valor calculado pelo ProDoctor.
            {resumo &&
              " Numa aba de unidade, entram só os convênios dela. Na Unimed o honorário vai direto ao médico, então o lote entra como desconto: é a parte da clínica."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ControleDePeriodo hoje={hoje} />
          {mes && (
            <Link
              href={`/repasses${alternarResumo.size ? `?${alternarResumo}` : ""}`}
              aria-pressed={resumo}
              className={buttonVariants({ variant: resumo ? "secondary" : "outline" })}
            >
              <ChartColumn aria-hidden />
              {resumo ? "Ocultar resumo" : "Mostrar resumo"}
            </Link>
          )}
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
        <Suspense fallback={<EsqueletoDeTela indicadores={resumo ? 4 : 0} tabelas={1} />}>
          <RepasseDoMes mes={mes} aba={aba} resumo={resumo} />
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
    </div>
  );
}

/**
 * O mês de repasse (issue 37): líquido, pago, a pagar, sem conta e desconto; a tabela por profissional com o desconto, o
 * débito entre meses por unidade (issues 44 e 27) e a situação; e, em Todas, por unidade. O nome e o botão Extrato abrem
 * o extrato da clínica numa aba nova; PDF abre o do médico, pronto para salvar (issue 49).
 */
async function RepasseDoMes({ mes, aba, resumo }: { mes: string; aba: Aba; resumo: boolean }) {
  const [linhas, titulos, profissionais, saldos, noOmie, sessao] = await Promise.all([
    lerResumoDeRepasses(mes, aba),
    lerTitulosComSituacao(mes, aba),
    lerRepassePorProfissional(mes, aba),
    // O débito entre meses só aparece em Todas, com a unidade de cada um.
    aba === "todas" ? lerSaldosDoMes(mes) : null,
    // Só o mês a partir da data de corte tem repasse no Omie (issue 27); antes dela a coluna não aparece.
    lerRepassesNoOmie(mes, aba),
    carregarSessao(),
  ]);
  const perfis = sessao?.perfis ?? [];
  const podeAprovar = temPermissao(perfis, "aprovar_despesa");
  const podeEnviar = temPermissao(perfis, "enviar_omie");
  const comOmie = noOmie.size > 0;
  // O nome de quem decidiu vem do Auth, e só é lido quando há alguma decisão no mês.
  const nomes = [...noOmie.values()].some((rs) => rs.some((r) => r.decidido_por)) ? await lerNomesDosUsuarios() : new Map<string, string>();
  const total = linhas.find((l) => l.agrupamento === "total");
  // A ordem (maior valor primeiro) vem do banco, em numeric exato.
  const unidades = linhas.filter((l) => l.agrupamento === "unidade");
  const situacoes = totaisPorSituacao(titulos);
  const aRepassar = situacoes.liquido - situacoes.desconto;
  const semLigacao = situacoes.sem_conta === aRepassar && aRepassar > 0n;

  return (
    <>
      {resumo ? (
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
        </>
      ) : (
        // Sem o resumo, os totais do mês numa linha só, acima da tabela.
        <p className="text-sm text-muted-foreground tabular-nums">
          {total?.titulos ?? 0} títulos · líquido <b className="text-foreground">{formatarCentavos(situacoes.liquido)}</b> · pago{" "}
          <b className="text-foreground">{formatarCentavos(situacoes.pago)}</b> · a pagar{" "}
          <b className="text-foreground">{formatarCentavos(situacoes.a_pagar)}</b> · sem conta{" "}
          <b className="text-foreground">{formatarCentavos(situacoes.sem_conta)}</b> · desconto Unimed{" "}
          <b className="text-foreground">{formatarCentavos(situacoes.desconto)}</b>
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
                {comOmie && <TableHead>Omie</TableHead>}
                <TableHead className="text-right">Extrato</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profissionais.map((l) => {
                // Quem só tem débito anterior não tem procedimento no mês: não há extrato para abrir.
                const extrato = l.titulos > 0 ? linkDoExtrato(mes, aba, l) : null;
                return (
                  <TableRow key={l.chave}>
                    <TableCell>
                      {extrato ? (
                        <Link href={extrato} target="_blank" className="underline-offset-4 hover:underline">
                          <Nome nome={l.nome} id={l.profissional_id} ehMedico={l.eh_medico} />
                        </Link>
                      ) : (
                        <Nome nome={l.nome} id={l.profissional_id} ehMedico={l.eh_medico} />
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{l.titulos}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.linhas}</TableCell>
                    <Valor centavos={l.aRepassar} />
                    <Valor centavos={l.desconto} />
                    {saldos ? (
                      <>
                        <Debito saldo={l.saldo} campo="anterior" />
                        <Valor centavos={l.saldo?.aPagar ?? 0n} forte />
                        <Debito saldo={l.saldo} campo="paraOProximo" />
                      </>
                    ) : (
                      <Valor centavos={l.aRepassar + l.desconto} forte />
                    )}
                    <TableCell>
                      <EtiquetaDeSituacao situacao={l.situacao} />
                    </TableCell>
                    {comOmie && (
                      <TableCell>
                        {l.profissional_id !== null && noOmie.has(l.profissional_id) ? (
                          <EstadoNoOmie
                            nome={l.nome}
                            repasses={noOmie.get(l.profissional_id)!.map((r) => naLinha(r, nomes))}
                            podeAprovar={podeAprovar}
                            podeEnviar={podeEnviar}
                            variasUnidades={aba === "todas"}
                          />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      {extrato && (
                        <div className="flex justify-end gap-1.5">
                          <Link href={extrato} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
                            <FileText aria-hidden />
                            Extrato
                          </Link>
                          {l.profissional_id !== null && (
                            <Link
                              href={linkDoPdf(mes, l.profissional_id)}
                              target="_blank"
                              className={buttonVariants({ variant: "ghost", size: "sm" })}
                              aria-label={`PDF do extrato de ${l.nome} para o médico`}
                            >
                              PDF
                            </Link>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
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
                  <TableCell colSpan={comOmie ? 3 : 2} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
        {resumo && (
          <p className="mt-2 text-xs text-muted-foreground">
            O nome ou o botão Extrato abre o extrato da clínica, com cada procedimento; PDF abre o do médico, pronto para salvar.{" "}
            {comOmie &&
              "Na coluna Omie, cada repasse do médico numa unidade vai como uma conta a pagar, só depois de aprovado; se o valor mudar no ProDoctor, ele volta a esperar aprovação. "}
            {saldos
              ? "Quando o desconto da Unimed passa do que o médico tem a receber numa unidade, o débito fica para os meses seguintes, naquela unidade: Stella e Sabin são empresas diferentes, e o débito de uma não abate o repasse da outra. O débito é contado desde o primeiro mês de repasse do Hub; um acerto feito por fora não aparece aqui."
              : "O débito que passa de um mês para o outro aparece na aba Todas, com a unidade de cada um."}
          </p>
        )}
      </section>

      {/* Só em Todas (o banco só devolve aí): numa aba de unidade seria uma linha só. */}
      {resumo && unidades.length > 0 && (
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
    </>
  );
}

export default function Repasses({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
