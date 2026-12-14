import { Suspense } from "react";
import { cn } from "cn";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { formatarData as dataBr } from "@/dominio/formatar-data";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { exigirAcesso } from "@/lib/sessao";
import { hojeEmSaoPaulo, lerSelecao, mudarSelecao, paraQuery, type Aba, type Busca } from "@/dominio/selecao";
import { AbasDeUnidade, ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { MesSemDados } from "@/components/mes-sem-dados";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AlertTriangle, CalendarClock, CircleCheck, CircleMinus, Download, HandCoins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { totalAnterior, totalAPagar, totalParaOProximo } from "@/repasses/saldo";
import {
  ROTULO_DA_SITUACAO,
  totaisPorSituacao,
  type SituacaoDoRepasse,
} from "@/repasses/situacao";
import { lerRepassePorProfissional, lerResumoDeRepasses, lerSaldosDoMes, lerTitulosComSituacao } from "./dados";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status, type Tom } from "@/components/status";
import { Vazio } from "@/components/vazio";

type ARepassar = {
  profissional_id: number | null;
  nome: string;
  eh_medico: boolean | null;
  procedimentos: number;
  bruto: string;
  mes_mais_antigo: string;
};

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

/** Uma célula de dinheiro: zero apagado e negativo em destaque, para o desconto e o débito saltarem à vista. */
function Valor({ centavos, forte }: { centavos: bigint; forte?: boolean }) {
  return (
    <TableCell
      className={cn(
        "text-right tabular-nums",
        centavos < 0n && "text-destructive",
        centavos === 0n && "text-muted-foreground",
        forte && "font-semibold",
      )}
    >
      {formatarCentavos(centavos)}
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
          <RepasseDoMes mes={mes} aba={aba} />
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
 * os títulos.
 */
async function RepasseDoMes({ mes, aba }: { mes: string; aba: Aba }) {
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
        <BlocoDoMes fundo="oliva" titulo="A descontar" Icone={CircleMinus} valor={formatarCentavos(situacoes.desconto)}>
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
                <TableHead className="text-right">A repassar</TableHead>
                <TableHead className="text-right">A descontar</TableHead>
                {saldos ? (
                  <>
                    <TableHead className="text-right">Débito anterior</TableHead>
                    <TableHead className="text-right">Valor a pagar</TableHead>
                    <TableHead className="text-right">Débito p/ próximo mês</TableHead>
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
                      <Valor centavos={l.saldo?.anterior ?? 0n} />
                      <Valor centavos={l.saldo?.aPagar ?? 0n} forte />
                      <Valor centavos={l.saldo?.paraOProximo ?? 0n} />
                    </>
                  ) : (
                    <Valor centavos={l.aRepassar + l.desconto} forte />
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
          {saldos
            ? "Quando o desconto passa do que o médico tem a receber, o débito fica para os meses seguintes. O débito é contado desde o primeiro mês de repasse do Hub; um acerto feito por fora não aparece aqui."
            : "O débito que passa de um mês para o outro soma as duas unidades: veja na aba Todas."}
        </p>
      </section>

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

async function ARepassarAgora({ aba }: { aba: Aba }) {
  const { data, error } = await criarClienteAdmin().rpc("a_repassar", { p_aba: aba });
  if (error) throw new Error(error.message);
  const pendentes = (data ?? []) as ARepassar[];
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
