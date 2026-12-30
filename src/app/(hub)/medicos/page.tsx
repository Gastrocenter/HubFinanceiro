import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays, Stethoscope, TrendingUp, Users } from "lucide-react";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Busca, type Selecao } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import {
  dividirArredondando,
  lerOrdem,
  lerPeriodo,
  mediaPorDia,
  mesesDoPeriodo,
  ordenarRanking,
  type Agregado,
  type Periodo,
} from "@/medicos/ranking";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { BotaoDeExportar } from "@/components/botao-de-exportar";
import { TabelaDeNumeros, type ColunaDeNumeros } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Vazio } from "@/components/vazio";
import { lerRanking } from "./dados";
import { FiltroDePeriodo } from "./filtro-de-periodo";

const rotuloDoIntervalo = (meses: string[]) =>
  meses.length === 1 ? rotuloDoMes(meses[0]) : `${rotuloDoMes(meses[0])} a ${rotuloDoMes(meses.at(-1)!)}`;

/** As somas de um grupo de profissionais, nas colunas da tabela. */
const somaDe = (a: Agregado) => ({
  procedimentos: a.procedimentos.toLocaleString("pt-BR"),
  bruto: formatarReais(a.bruto),
  glosa: formatarReais(a.glosa),
  repasse: a.repasseCentavos === null ? "—" : formatarCentavos(a.repasseCentavos),
});

async function RankingDoPeriodo({ selecao, periodo, query, busca, verRepasse }: {
  selecao: Selecao; periodo: Periodo; query: string; busca: Busca; verRepasse: boolean;
}) {
  const meses = mesesDoPeriodo(selecao.mes, periodo);
  const ranking = await lerRanking(meses, selecao.aba, verRepasse);
  const { coluna, direcao } = lerOrdem(busca);
  const medicos = ordenarRanking(ranking.medicos, coluna, direcao);
  const comProducao = medicos.filter((m) => m.procedimentos > 0);
  const brutoDosMedicos = comProducao.reduce((s, m) => s + arredondarParaCentavos(m.bruto), 0n);
  const t = ranking.total;

  const colunas: ColunaDeNumeros<(typeof medicos)[number]>[] = [
    {
      id: "nome",
      rotulo: "Médico",
      ordena: true,
      celula: (m) =>
        m.profissionalId === null ? (
          m.nome
        ) : (
          <Link href={comQuery(`/medicos/${m.profissionalId}`, trocarParametros(query, { ordem: null, dir: null }))} className="underline-offset-4 hover:underline">
            {m.nome}
          </Link>
        ),
    },
    { id: "especialidade", rotulo: "Especialidade", ordena: true, noCartao: "legenda", className: "text-muted-foreground", celula: (m) => m.especialidade ?? "—" },
    { id: "procedimentos", rotulo: "Procedimentos", numero: true, ordena: true, celula: (m) => m.procedimentos.toLocaleString("pt-BR") },
    { id: "bruto", rotulo: "Produzido", numero: true, ordena: true, noCartao: "destaque", celula: (m) => formatarReais(m.bruto) },
    { id: "glosa", rotulo: "Glosa", numero: true, ordena: true, celula: (m) => formatarReais(m.glosa) },
    { id: "ticket", rotulo: "Ticket médio", numero: true, ordena: true, celula: (m) => (m.procedimentos === 0 ? "—" : formatarCentavos(m.ticketCentavos)) },
    ...(verRepasse
      ? [
          {
            id: "repasse",
            rotulo: "Repasse",
            numero: true,
            ordena: true,
            celula: (m: (typeof medicos)[number]) => (m.repasseCentavos === null ? "—" : formatarCentavos(m.repasseCentavos)),
          },
        ]
      : []),
  ];

  if (t.procedimentos === 0 && medicos.length === 0) {
    return <Vazio titulo={`Nenhum procedimento em ${rotuloDoIntervalo(meses)}`} descricao="Troque o mês ou o período para ver a produção dos médicos." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Procedimentos" Icone={Stethoscope} valor={t.procedimentos.toLocaleString("pt-BR")}>
          {rotuloDoIntervalo(meses)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(t.bruto)}>
          Glosa de {formatarReais(t.glosa)}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Média por dia" Icone={CalendarDays} valor={mediaPorDia(t.procedimentos, ranking.dias)}>
          Procedimentos por dia com atendimento ({ranking.dias} {ranking.dias === 1 ? "dia" : "dias"})
        </BlocoDoMes>
        <BlocoDoMes
          fundo="amarelo"
          titulo="Média por médico"
          Icone={Users}
          valor={comProducao.length === 0 ? "—" : formatarCentavos(dividirArredondando(brutoDosMedicos, BigInt(comProducao.length)))}
        >
          Produzido por médico com atendimento ({comProducao.length})
        </BlocoDoMes>
      </div>

      <BlocoDaTela
        titulo="Produção por médico"
        acoes={<BotaoDeExportar href={comQuery("/medicos/exportar", query)} />}
        nota={`Só aparece um a um quem está marcado como médico em Cadastros. O total soma todos os profissionais e é o mesmo da tela de Receita${verRepasse ? "; o repasse é o dos lotes de cada mês, como na tela de Repasses" : ""}.`}
      >
        <TabelaDeNumeros
          colunas={colunas}
          linhas={medicos}
          chave={(m) => m.chave}
          ordenacao={{ caminho: "/medicos", query, coluna, direcao }}
          somas={[
            ...(ranking.outros.profissionais > 0
              ? [{ chave: "outros", rotulo: `Outros profissionais, não médicos (${ranking.outros.profissionais})`, valores: somaDe(ranking.outros) }]
              : []),
            ...(ranking.naoRevisados.profissionais > 0
              ? [
                  {
                    chave: "nao-revisados",
                    rotulo: (
                      <Link href="/cadastros?tipo=profissional&filtro=a-revisar" className="underline">
                        A revisar em Cadastros ({ranking.naoRevisados.profissionais})
                      </Link>
                    ),
                    valores: somaDe(ranking.naoRevisados),
                  },
                ]
              : []),
            { chave: "total", rotulo: "Total", valores: somaDe(t) },
          ]}
        />
      </BlocoDaTela>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const verRepasse = temPermissao(sessao.perfis, "ver_repasse");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const periodo = lerPeriodo(endereco);
  const query = paraQuery(endereco);

  return (
    <Tela>
      <CabecalhoDaTela titulo="Médicos" descricao="Quanto cada médico atendeu e produziu, pela data do atendimento.">
        <FiltroDePeriodo caminho="/medicos" query={query} periodo={periodo} />
        <ControleDePeriodo hoje={hoje} />
      </CabecalhoDaTela>
      <AvisoDeUnidade aba={selecao.aba} />
      <Suspense key={`${selecao.mes}-${selecao.aba}-${periodo}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} soConteudo />}>
        <RankingDoPeriodo selecao={selecao} periodo={periodo} query={query} busca={endereco} verRepasse={verRepasse} />
      </Suspense>
    </Tela>
  );
}

export default function Medicos({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
