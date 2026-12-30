import { Suspense } from "react";
import Link from "next/link";
import { Ban, TrendingUp, Wallet } from "lucide-react";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Busca, type Selecao } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import {
  lerOrdemDosConvenios,
  ordenarConvenios,
  rotuloDaUnidade,
  taxaDeGlosa,
  type LinhaDoConvenio,
} from "@/convenios/convenios";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { BotaoDeExportar } from "@/components/botao-de-exportar";
import { TabelaDeNumeros, type ColunaDeNumeros } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Vazio } from "@/components/vazio";
import { lerConvenios } from "./dados";

const COLUNAS_DE_NUMERO: ColunaDeNumeros<LinhaDoConvenio>[] = [
  { id: "bruto", rotulo: "Produzido", numero: true, ordena: true, noCartao: "destaque", celula: (l) => formatarReais(l.bruto) },
  { id: "glosa", rotulo: "Glosa", numero: true, ordena: true, celula: (l) => formatarReais(l.glosa) },
  { id: "taxa", rotulo: "Taxa de glosa", numero: true, ordena: true, celula: (l) => taxaDeGlosa(l.glosa, l.bruto)?.texto ?? "—" },
  { id: "recuperado", rotulo: "Recuperado", numero: true, ordena: true, celula: (l) => formatarReais(l.recuperado) },
  { id: "a_receber", rotulo: "A receber", numero: true, ordena: true, celula: (l) => formatarReais(l.a_receber) },
];

async function Lista({ selecao, query, busca }: { selecao: Selecao; query: string; busca: Busca }) {
  const linhas = await lerConvenios(selecao.mes, selecao.aba);
  const { coluna, direcao } = lerOrdemDosConvenios(busca);
  const ordenadas = ordenarConvenios(linhas, coluna, direcao);
  const soma = (c: "bruto" | "glosa" | "recuperado" | "a_receber") => somarValores(linhas.map((l) => l[c]));
  const bruto = soma("bruto");
  const glosa = soma("glosa");
  const procedimentos = linhas.reduce((s, l) => s + l.procedimentos, 0);
  const taxa = taxaDeGlosa(glosa, bruto);

  if (linhas.length === 0) {
    return <Vazio titulo={`Nenhum convênio com produção em ${rotuloDoMes(selecao.mes)}`} descricao="Nem conta a receber em aberto nesta aba." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(bruto)}>
          {procedimentos.toLocaleString("pt-BR")} procedimentos em {rotuloDoMes(selecao.mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Glosado" Icone={Ban} valor={formatarReais(glosa)}>
          {taxa ? `${taxa.texto} do produzido` : "Sem produção no mês"}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="Recuperado" Icone={TrendingUp} valor={formatarReais(soma("recuperado"))}>
          Glosa revertida no mês
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="A receber" Icone={Wallet} valor={formatarReais(soma("a_receber"))}>
          Contas de convênio em aberto, de qualquer vencimento
        </BlocoDoMes>
      </div>

      <BlocoDaTela
        titulo={`Convênios em ${rotuloDoMes(selecao.mes)}`}
        acoes={<BotaoDeExportar href={comQuery("/convenios/exportar", query)} />}
        nota="O produzido soma o mesmo que a tela de Receita. O ProDoctor não diz se a glosa está em recurso ou perdida: a tela mostra só o glosado e o recuperado."
      >
        <TabelaDeNumeros
          colunas={[
            {
              id: "nome",
              rotulo: "Convênio",
              ordena: true,
              celula: (l) =>
                l.convenio_id === null ? (
                  l.nome
                ) : (
                  <Link href={comQuery(`/convenios/${l.convenio_id}`, trocarParametros(query, { ordem: null, dir: null }))} className="underline-offset-4 hover:underline">
                    {l.nome}
                  </Link>
                ),
            },
            { id: "unidade", rotulo: "Unidade", ordena: true, noCartao: "legenda", className: "whitespace-nowrap text-muted-foreground", celula: (l) => rotuloDaUnidade(l.unidade) },
            ...COLUNAS_DE_NUMERO,
          ]}
          linhas={ordenadas}
          chave={(l) => l.convenio_id ?? l.nome}
          ordenacao={{ caminho: "/convenios", query, coluna, direcao }}
          somas={[
            {
              chave: "total",
              rotulo: `Total (${linhas.length} ${linhas.length === 1 ? "convênio" : "convênios"})`,
              valores: {
                bruto: formatarReais(bruto),
                glosa: formatarReais(glosa),
                taxa: taxa?.texto ?? "—",
                recuperado: formatarReais(soma("recuperado")),
                a_receber: formatarReais(soma("a_receber")),
              },
            },
          ]}
        />
      </BlocoDaTela>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_receita");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const query = paraQuery(endereco);
  return (
    <Tela>
      <CabecalhoDaTela titulo="Convênios" descricao="Quanto cada convênio produziu, quanto glosou e quanto ainda falta receber.">
        <ControleDePeriodo hoje={hoje} />
      </CabecalhoDaTela>
      <AvisoDeUnidade aba={selecao.aba} />
      <Suspense key={`${selecao.mes}-${selecao.aba}`} fallback={<EsqueletoDeTela indicadores={4} tabelas={1} soConteudo />}>
        <Lista selecao={selecao} query={query} busca={endereco} />
      </Suspense>
    </Tela>
  );
}

export default function Convenios({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
