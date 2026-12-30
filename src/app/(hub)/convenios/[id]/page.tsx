import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Scale, TrendingUp, Wallet } from "lucide-react";
import { comQuery } from "@/dominio/endereco";
import { formatarData } from "@/dominio/formatar-data";
import { centavosParaDesenho, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, somarMeses, type Busca } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { linkDaConta } from "@/contas/visao-do-mes";
import { margemCentavos, rotuloDaUnidade, taxaDeGlosa } from "@/convenios/convenios";
import type { LinhaDeProcedimento } from "@/receita/lista-de-procedimentos";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status } from "@/components/status";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { TabelaDeNumeros } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela, Tela } from "@/components/tela";

type MesDoConvenio = { mes: string; procedimentos: number; bruto: string; glosa: string; recuperado: string; recebido: string; repasse_centavos: string };
type ContaDoConvenio = { id: number; numero: string; data_vencimento: string | null; valor: string; vencida: boolean; item: string };
type Convenio = { id: number; nome: string; unidade: string | null };

async function Painel({ convenio, mes, hoje, verRepasse }: { convenio: Convenio; mes: string; hoje: string; verRepasse: boolean }) {
  const db = criarClienteAdmin();
  const [meses, contas, glosas] = await Promise.all([
    db.rpc("resumo_do_convenio", { p_convenio_id: convenio.id, p_mes_de: somarMeses(mes, -5), p_mes_ate: mes }).then(({ data, error }) => {
      if (error) throw new Error(`resumo do convênio: ${error.message}`);
      return (data ?? []) as MesDoConvenio[];
    }),
    db.rpc("contas_do_convenio", { p_convenio_id: convenio.id, p_hoje: hoje }).then(({ data, error }) => {
      if (error) throw new Error(`contas do convênio: ${error.message}`);
      return (data ?? []) as ContaDoConvenio[];
    }),
    lerTudo<LinhaDeProcedimento>(
      (de, ate) => db.rpc("listar_procedimentos", { p_mes: mes, p_aba: "todas", p_filtro: "glosa", p_convenio_id: convenio.id }).range(de, ate),
      `glosas do convênio`,
    ),
  ]);
  const atual = meses.at(-1);
  const aReceber = somarValores(contas.map((c) => c.valor));
  const vencidas = contas.filter((c) => c.vencida).length;
  const taxa = atual ? taxaDeGlosa(atual.glosa, atual.bruto) : null;
  const maior = Math.max(1, ...meses.map((m) => centavosParaDesenho(m.bruto)));

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(atual?.bruto ?? "0")}>
          {atual?.procedimentos ?? 0} procedimentos em {rotuloDoMes(mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Glosa" Icone={Ban} valor={formatarReais(atual?.glosa ?? "0")}>
          {taxa ? `${taxa.texto} do produzido` : "Sem produção no mês"} · recuperado {formatarReais(atual?.recuperado ?? "0")}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="A receber" Icone={Wallet} valor={formatarReais(aReceber)}>
          {contas.length} {contas.length === 1 ? "conta" : "contas"} em aberto{vencidas > 0 ? `, ${vencidas} vencidas` : ""}
        </BlocoDoMes>
        <BlocoDoMes
          fundo="amarelo"
          titulo="Margem"
          Icone={Scale}
          valor={verRepasse && atual ? formatarCentavos(margemCentavos(atual.bruto, atual.glosa, BigInt(atual.repasse_centavos))) : "—"}
        >
          {verRepasse
            ? `Produzido − glosa − parte do médico, ${formatarCentavos(atual?.repasse_centavos ?? "0")} nos lotes do mês`
            : "Seu perfil não vê a tela de repasses."}
        </BlocoDoMes>
      </div>

      <BlocoDaTela titulo="Evolução em 6 meses" nota="Recebido são as contas do convênio baixadas no mês, pelo valor recebido. Não é o mesmo mês da produção.">
        <TabelaDeNumeros
          colunas={[
            { id: "mes", rotulo: "Mês", className: "whitespace-nowrap", celula: (m) => rotuloDoMes(m.mes) },
            {
              id: "barra",
              rotulo: "",
              className: "w-1/3 max-lg:hidden",
              noCartao: "legenda",
              celula: (m) => (
                <span className="mt-1.5 block h-2.5 sm:mt-0 w-full min-w-32 rounded-full bg-muted" aria-hidden>
                  <span className="block h-full rounded-full bg-chart-2" style={{ width: `${(centavosParaDesenho(m.bruto) / maior) * 100}%` }} />
                </span>
              ),
            },
            { id: "bruto", rotulo: "Produzido", numero: true, noCartao: "destaque", celula: (m) => formatarReais(m.bruto) },
            { id: "glosa", rotulo: "Glosa", numero: true, celula: (m) => formatarReais(m.glosa) },
            { id: "recebido", rotulo: "Recebido", numero: true, celula: (m) => formatarReais(m.recebido) },
          ]}
          linhas={meses}
          chave={(m) => m.mes}
        />
      </BlocoDaTela>

      <BlocoDaTela titulo="A receber" descricao="As contas em aberto, de qualquer vencimento. A data abre a conta em Contas a receber.">
        <TabelaDeNumeros
          colunas={[
            {
              id: "vencimento",
              rotulo: "Vencimento",
              className: "tabular-nums",
              celula: (c) =>
                c.data_vencimento ? (
                  <Link
                    href={linkDaConta({ natureza: "receber", vencimento: c.data_vencimento, fornecedor: convenio.nome }, c.vencida ? "vencida" : "aberta", "todas", hoje)}
                    className="underline-offset-4 hover:underline"
                  >
                    {formatarData(c.data_vencimento)}
                  </Link>
                ) : (
                  "—"
                ),
            },
            { id: "numero", rotulo: "Conta nº", className: "tabular-nums", celula: (c) => c.numero },
            { id: "situacao", rotulo: "Situação", celula: (c) => (c.vencida ? <Status tom="atencao">Vencida</Status> : <Status tom="info">Em aberto</Status>) },
            { id: "valor", rotulo: "Valor", numero: true, noCartao: "destaque", celula: (c) => formatarReais(c.valor) },
          ]}
          linhas={contas}
          chave={(c) => c.id}
          vazio="Nenhuma conta em aberto."
          somas={contas.length > 0 ? [{ chave: "total", rotulo: "Total em aberto", valores: { valor: formatarReais(aReceber) } }] : []}
        />
      </BlocoDaTela>

      <BlocoDaTela titulo={`Glosas de ${rotuloDoMes(mes)}`}>
        <TabelaDeNumeros
          colunas={[
            { id: "data", rotulo: "Data", noCartao: "legenda", className: "whitespace-nowrap tabular-nums font-normal", celula: (g) => formatarData(g.data) },
            { id: "procedimento", rotulo: "Procedimento", noCartao: "titulo", celula: (g) => g.procedimento },
            { id: "profissional", rotulo: "Profissional", celula: (g) => g.profissional },
            { id: "glosa", rotulo: "Glosado", numero: true, noCartao: "destaque", celula: (g) => formatarReais(g.glosa) },
            { id: "recuperado", rotulo: "Recuperado", numero: true, celula: (g) => formatarReais(g.recuperado) },
          ]}
          linhas={glosas}
          chave={(g) => g.id}
          vazio="Nenhuma glosa neste mês."
          somas={
            glosas[0]
              ? [
                  {
                    chave: "total",
                    rotulo: `${glosas[0].total_linhas} ${glosas[0].total_linhas === 1 ? "procedimento" : "procedimentos"} com glosa`,
                    valores: { glosa: formatarReais(glosas[0].total_glosa), recuperado: formatarReais(glosas[0].total_recuperado) },
                  },
                ]
              : []
          }
        />
      </BlocoDaTela>
    </>
  );
}

async function Conteudo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const verRepasse = temPermissao(sessao.perfis, "ver_repasse");
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const { data, error } = await criarClienteAdmin().from("convenios").select("id, nome, unidade").eq("id", id).maybeSingle();
  if (error) throw new Error(`convênio: ${error.message}`);
  if (!data) notFound();
  const convenio = data as Convenio;
  const hoje = hojeEmSaoPaulo();
  const endereco = await searchParams;
  const { mes } = lerSelecao(endereco, hoje);

  return (
    <Tela>
      <CabecalhoDaTela
        titulo={convenio.nome}
        descricao={`${rotuloDaUnidade(convenio.unidade)} · produção, glosa e recebimentos deste convênio.`}
        voltar={{ href: comQuery("/convenios", paraQuery(endereco)), rotulo: "Convênios" }}
      >
        <ControleDePeriodo hoje={hoje} />
      </CabecalhoDaTela>
      <Suspense key={mes} fallback={<EsqueletoDeTela indicadores={4} tabelas={2} soConteudo />}>
        <Painel convenio={convenio} mes={mes} hoje={hoje} verRepasse={verRepasse} />
      </Suspense>
    </Tela>
  );
}

export default function PaginaDoConvenio(props: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo {...props} />
    </Suspense>
  );
}
