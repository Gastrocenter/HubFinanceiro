import { Suspense } from "react";
import Link from "next/link";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarDataHora } from "@/dominio/formatar-data";
import { temPermissao } from "@/dominio/permissoes";
import { lerRepasseNoOmie, rotuloDoApp, type RepasseNoOmie } from "@/omie/aprovacao";
import { carregarSessao, exigirAcesso } from "@/lib/sessao";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { hojeEmSaoPaulo, lerSelecao, mudarSelecao, paraQuery, primeiro, type Aba, type Busca } from "@/dominio/selecao";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { MesSemDados } from "@/components/mes-sem-dados";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AlertTriangle, CalendarClock, CircleCheck, CircleMinus, HandCoins } from "lucide-react";
import { AbasDaTela } from "@/components/abas-da-tela";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { BotaoDeExportar } from "@/components/botao-de-exportar";
import { TabelaDeNumeros, type ColunaDeNumeros } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela, Tela } from "@/components/tela";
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
import { EstadoNoOmie, MenuDoRepasse, type RepasseNaLinha } from "./estado-no-omie";
import { debito, dinheiro, Nome } from "./celulas";
import { linkDoPdf } from "./extrato-do-profissional";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status, type Tom } from "@/components/status";
import { Vazio } from "@/components/vazio";

const TOM_DA_SITUACAO: Record<SituacaoDoRepasse | "parcial", Tom> = { pago: "sucesso", a_pagar: "info", sem_conta: "atencao", desconto: "neutro", parcial: "neutro" };

function EtiquetaDeSituacao({ situacao }: { situacao: SituacaoDoRepasse | "parcial" | null }) {
  if (situacao === null) return "—";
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
  // O link antigo do resumo (`?resumo=1`) continua valendo.
  const resumo = primeiro(endereco, "ver") === "resumo" || primeiro(endereco, "resumo") === "1";
  const daAba = (ver: string | null) => comQuery("/repasses", trocarParametros(query, { ver, resumo: null }));
  const db = criarClienteAdmin();
  const { data: meses, error: e1 } = await db.rpc("meses_com_repasse");
  if (e1) throw new Error(e1.message);
  const disponiveis = (meses ?? []) as string[];
  // O mês vem do controle comum (issue 12); mês sem lote mostra o vazio com o atalho para o último que tem.
  const mes = disponiveis.includes(pedido) ? pedido : undefined;
  const ultimo = disponiveis[0];

  return (
    <Tela>
      <CabecalhoDaTela titulo="Repasse médico" descricao="O que cada médico tem a receber, pelos lotes de repasse do ProDoctor.">
        <ControleDePeriodo hoje={hoje} />
        {mes && <BotaoDeExportar href={comQuery("/repasses/exportar", query)} />}
      </CabecalhoDaTela>

      {mes ? (
        <AbasDaTela
          rotulo="Visão do repasse"
          atual={resumo ? "resumo" : "medicos"}
          abas={[
            { valor: "medicos", rotulo: "Por médico", href: daAba(null) },
            { valor: "resumo", rotulo: "Resumo do mês", href: daAba("resumo") },
          ]}
        >
          <div className="flex flex-col gap-4">
            <AvisoDeUnidade aba={aba} />
            <Suspense key={`${mes}-${aba}-${resumo}`} fallback={<EsqueletoDeTela indicadores={resumo ? 4 : 0} tabelas={1} soConteudo />}>
              {resumo ? <ResumoDoMes mes={mes} aba={aba} /> : <PorMedico mes={mes} aba={aba} />}
            </Suspense>
          </div>
        </AbasDaTela>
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
    </Tela>
  );
}

/** O resumo do mês (issue 37): líquido, pago, a pagar, sem conta e desconto e, em Todas, a divisão por unidade. */
async function ResumoDoMes({ mes, aba }: { mes: string; aba: Aba }) {
  const [linhas, titulos] = await Promise.all([lerResumoDeRepasses(mes, aba), lerTitulosComSituacao(mes, aba)]);
  const total = linhas.find((l) => l.agrupamento === "total");
  // A ordem (maior valor primeiro) vem do banco, em numeric exato. Numa aba de unidade o banco não devolve nenhuma.
  const unidades = linhas.filter((l) => l.agrupamento === "unidade");
  const s = totaisPorSituacao(titulos);
  const aRepassar = s.liquido - s.desconto;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <BlocoDoMes fundo="escuro" titulo="Líquido do mês" Icone={HandCoins} valor={formatarCentavos(s.liquido)}>
          {total?.titulos ?? 0} títulos · {total?.linhas ?? 0} procedimentos
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Pago" Icone={CircleCheck} valor={formatarCentavos(s.pago)}>
          Lotes com todas as contas a pagar baixadas
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="A pagar" Icone={CalendarClock} valor={formatarCentavos(s.a_pagar)}>
          Lotes com conta a pagar em aberto
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Sem conta" Icone={AlertTriangle} valor={formatarCentavos(s.sem_conta)}>
          Lotes sem conta a pagar ligada no ProDoctor
        </BlocoDoMes>
        <BlocoDoMes fundo="oliva" titulo="Desconto Unimed" Icone={CircleMinus} valor={formatarCentavos(s.desconto)}>
          Parte da clínica no que o médico recebeu direto do convênio
        </BlocoDoMes>
      </div>
      {s.sem_conta === aRepassar && aRepassar > 0n && (
        <p className="text-sm text-muted-foreground">
          Nenhuma conta a pagar do ProDoctor traz o número do lote, então todo título aparece como sem conta. O pago e o a pagar
          passam a aparecer sozinhos quando o ProDoctor preencher esse número, ou quando o repasse for enviado ao Omie.
        </p>
      )}
      {unidades.length > 0 && (
        <BlocoDaTela titulo="Por unidade do convênio" nota="Um lote com convênios das duas unidades conta nas duas, cada uma com a sua parte.">
          <TabelaDeNumeros
            colunas={[
              { id: "unidade", rotulo: "Unidade", celula: (l) => l.nome },
              { id: "titulos", rotulo: "Títulos", numero: true, celula: (l) => String(l.titulos) },
              { id: "procedimentos", rotulo: "Procedimentos", numero: true, celula: (l) => String(l.linhas) },
              { id: "liquido", rotulo: "Líquido do mês", numero: true, noCartao: "destaque", celula: (l) => dinheiro(BigInt(l.total_centavos)) },
            ]}
            linhas={unidades}
            chave={(l) => l.nome}
          />
        </BlocoDaTela>
      )}
    </>
  );
}

/**
 * A tabela por profissional: o repasse do mês, o desconto, o débito entre meses por unidade (issues 44 e 27), o valor a
 * pagar e o estado, com o próximo passo de quem aprova ou envia. O nome abre o extrato da clínica numa aba nova (issue 49).
 */
async function PorMedico({ mes, aba }: { mes: string; aba: Aba }) {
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
  // O nome de quem decidiu vem do Auth, e só é lido quando há alguma decisão no mês.
  const nomes = [...noOmie.values()].some((rs) => rs.some((r) => r.decidido_por)) ? await lerNomesDosUsuarios() : new Map<string, string>();
  const total = linhas.find((l) => l.agrupamento === "total");
  const s = totaisPorSituacao(titulos);
  const aRepassar = s.liquido - s.desconto;
  const doOmie = (l: LinhaDoRepasse) => (l.profissional_id === null ? [] : (noOmie.get(l.profissional_id) ?? [])).map((r) => naLinha(r, nomes));
  // Quem só tem débito anterior não tem procedimento no mês: não há extrato para abrir.
  const extratoDe = (l: LinhaDoRepasse) => (l.titulos > 0 ? linkDoExtrato(mes, aba, l) : null);

  const colunas: ColunaDeNumeros<LinhaDoRepasse>[] = [
    {
      id: "nome",
      rotulo: "Profissional",
      className: "min-w-44",
      celula: (l) => {
        const extrato = extratoDe(l);
        const nome = <Nome nome={l.nome} id={l.profissional_id} ehMedico={l.eh_medico} />;
        return (
          <>
            {extrato ? (
              <Link href={extrato} target="_blank" className="underline-offset-4 hover:underline">
                {nome}
              </Link>
            ) : (
              nome
            )}
            <span className="block text-xs font-normal text-muted-foreground">
              {l.titulos > 0 ? `${l.linhas} ${l.linhas === 1 ? "procedimento" : "procedimentos"}` : "Só débito de meses anteriores"}
            </span>
          </>
        );
      },
    },
    { id: "repasse", rotulo: "Repasse do mês", numero: true, celula: (l) => dinheiro(l.aRepassar) },
    { id: "desconto", rotulo: "Desconto Unimed", numero: true, celula: (l) => dinheiro(l.desconto) },
    ...(saldos
      ? ([
          { id: "anterior", rotulo: "Débito anterior", numero: true, celula: (l) => debito(l.saldo, "anterior") },
          { id: "pagar", rotulo: "Valor a pagar", numero: true, noCartao: "destaque", className: "font-semibold", celula: (l) => dinheiro(l.saldo?.aPagar ?? 0n) },
          { id: "proximo", rotulo: "Fica para o próximo", numero: true, celula: (l) => debito(l.saldo, "paraOProximo") },
        ] satisfies ColunaDeNumeros<LinhaDoRepasse>[])
      : ([
          { id: "pagar", rotulo: "Líquido do mês", numero: true, noCartao: "destaque", className: "font-semibold", celula: (l) => dinheiro(l.aRepassar + l.desconto) },
        ] satisfies ColunaDeNumeros<LinhaDoRepasse>[])),
    {
      id: "situacao",
      rotulo: "Situação",
      // Com repasse no Omie, vale o estado dele; sem, a conta a pagar do ProDoctor.
      celula: (l) => {
        const repasses = doOmie(l);
        return repasses.length > 0 ? (
          <EstadoNoOmie nome={l.nome} repasses={repasses} podeAprovar={podeAprovar} podeEnviar={podeEnviar} variasUnidades={aba === "todas"} />
        ) : (
          <EtiquetaDeSituacao situacao={l.situacao} />
        );
      },
    },
    {
      id: "acoes",
      rotulo: "Ações",
      noCartao: "acao",
      className: "w-12 text-right",
      celula: (l) => (
        <MenuDoRepasse
          nome={l.nome}
          extrato={extratoDe(l)}
          pdf={l.titulos > 0 && l.profissional_id !== null ? linkDoPdf(mes, l.profissional_id) : null}
          repasses={doOmie(l)}
          podeAprovar={podeAprovar}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
    <TabelaDeNumeros
      colunas={colunas}
      linhas={profissionais}
      chave={(l) => l.chave}
      vazio="Nenhum repasse nesta unidade no mês."
      somas={
        total
          ? [
              {
                chave: "total",
                rotulo: `Total · ${total.linhas} procedimentos`,
                valores: {
                  repasse: dinheiro(aRepassar),
                  desconto: dinheiro(s.desconto),
                  ...(saldos
                    ? { anterior: dinheiro(totalAnterior(saldos)), pagar: dinheiro(totalAPagar(saldos)), proximo: dinheiro(totalParaOProximo(saldos)) }
                    : { pagar: dinheiro(s.liquido) }),
                },
              },
            ]
          : []
      }
    />
    <p className="max-w-4xl text-xs text-muted-foreground">{notaDaTabela(aba)}</p>
    </div>
  );
}

/** Como ler a tabela: o que não cabe no cabeçalho das colunas. */
function notaDaTabela(aba: Aba): string {
  return aba === "todas"
    ? "Quando o desconto da Unimed passa do que o médico tem a receber numa unidade, o débito fica para os meses seguintes, na mesma unidade: Stella e Sabin são empresas diferentes. Ele é contado desde o primeiro mês de repasse do Hub; um acerto feito por fora não aparece aqui."
    : "Na Unimed o honorário vai direto ao médico, então o lote entra como desconto: é a parte da clínica. O débito que passa de um mês para o outro aparece em Todas.";
}

export default function Repasses({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
