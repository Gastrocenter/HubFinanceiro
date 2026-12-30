import { Suspense } from "react";
import Link from "next/link";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { exigirAcesso } from "@/lib/sessao";
import { comQuery, trocarParametros } from "@/dominio/endereco";
import { hojeEmSaoPaulo, lerSelecao, levarSelecao, mudarSelecao, paraQuery, type Aba, type Busca } from "@/dominio/selecao";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { AvisoDeUnidade } from "@/components/aviso-de-unidade";
import { MesSemDados } from "@/components/mes-sem-dados";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AbasDaTela } from "@/components/abas-da-tela";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { TabelaDeNumeros, type ColunaDeNumeros } from "@/components/tabela-de-numeros";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status } from "@/components/status";
import { Vazio } from "@/components/vazio";
import { Skeleton } from "@/components/ui/skeleton";
import { temPermissao } from "@/dominio/permissoes";
import { lerLista, lerVisao } from "@/receita/lista-de-procedimentos";
import { BlocosCarregando, BlocosDaProducao } from "./blocos-da-producao";
import { ListaDeProcedimentos } from "./lista-de-procedimentos";

type Linha = {
  agrupamento: "total" | "unidade" | "profissional";
  id: number | null;
  nome: string;
  eh_medico: boolean | null;
  linhas: number;
  bruto: string;
  glosa: string;
  recuperado: string;
  liquido: string;
};

/** Maior bruto primeiro, comparando em centavos inteiros (sem ponto flutuante). */
function porBruto(a: Linha, b: Linha) {
  const d = arredondarParaCentavos(b.bruto) - arredondarParaCentavos(a.bruto);
  return d > 0n ? 1 : d < 0n ? -1 : 0;
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const selecao = lerSelecao(endereco, hoje);
  const { mes, aba } = selecao;
  const query = paraQuery(endereco);
  const db = criarClienteAdmin();
  const { data: meses, error: e1 } = await db.rpc("meses_com_receita");
  if (e1) throw new Error(e1.message);
  const disponiveis = (meses ?? []) as string[];
  const { filtro, pagina } = lerLista(endereco);
  const visao = lerVisao(endereco);
  const doResumo = trocarParametros(query, { ver: null, glosa: null, pagina: null });

  return (
    <Tela>
      <CabecalhoDaTela titulo="Receita" descricao="O que a clínica produziu no mês, pela data do atendimento. Líquido é o bruto menos a glosa, mais o recuperado.">
        <ControleDePeriodo hoje={hoje} />
      </CabecalhoDaTela>
      <AvisoDeUnidade aba={aba} />
      {disponiveis.length === 0 ? (
        <Vazio titulo="Ainda não há receita sincronizada" descricao="A receita aparece aqui depois da primeira sincronização com o ProDoctor." />
      ) : !disponiveis.includes(mes) ? (
        <MesSemDados
          titulo={`Nenhum procedimento em ${rotuloDoMes(mes)}`}
          descricao="O ProDoctor ainda não tem atendimento faturado neste mês."
          ultimo={disponiveis[0]}
          href={`/receita?${mudarSelecao(query, { mes: disponiveis[0] }, hoje)}`}
          oQue="receita"
        />
      ) : (
        <>
          <Suspense fallback={<BlocosCarregando />}>
            <BlocosDaProducao selecao={selecao} verRepasse={temPermissao(sessao.perfis, "ver_repasse")} />
          </Suspense>
          <AbasDaTela
            rotulo="Ver a receita por"
            atual={visao}
            abas={[
              { valor: "resumo", rotulo: "Resumo", href: comQuery("/receita", doResumo) },
              { valor: "procedimentos", rotulo: "Procedimentos", href: comQuery("/receita", trocarParametros(doResumo, { ver: "procedimentos" })) },
            ]}
          >
            <Suspense key={`${visao}-${mes}-${aba}-${filtro}-${pagina}`} fallback={<Skeleton className="h-96 rounded-[20px]" />}>
              {visao === "procedimentos" ? (
                <ListaDeProcedimentos selecao={selecao} filtro={filtro} pagina={pagina} query={query} />
              ) : (
                <ReceitaDoMes mes={mes} aba={aba} query={query} />
              )}
            </Suspense>
          </AbasDaTela>
        </>
      )}
    </Tela>
  );
}

const DINHEIRO: ColunaDeNumeros<Linha>[] = [
  { id: "linhas", rotulo: "Procedimentos", numero: true, celula: (l) => l.linhas.toLocaleString("pt-BR") },
  { id: "bruto", rotulo: "Bruto", numero: true, celula: (l) => formatarReais(l.bruto) },
  { id: "glosa", rotulo: "Glosa", numero: true, celula: (l) => formatarReais(l.glosa) },
  { id: "recuperado", rotulo: "Recuperado", numero: true, celula: (l) => formatarReais(l.recuperado) },
  { id: "liquido", rotulo: "Líquido", numero: true, noCartao: "destaque", celula: (l) => formatarReais(l.liquido) },
];

/** O resumo do mês: por unidade (só em Todas; numa aba de unidade seria uma linha só) e por profissional. */
async function ReceitaDoMes({ mes, aba, query }: { mes: string; aba: Aba; query: string }) {
  const { data, error } = await criarClienteAdmin().rpc("resumo_receita", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(error.message);
  const linhas = (data ?? []) as Linha[];
  // Os grupos particionam a mesma base, então cada tabela soma exatamente a linha "total" do banco.
  const total = linhas.find((l) => l.agrupamento === "total");
  const somas = total
    ? [{ chave: "total", rotulo: "Total", valores: Object.fromEntries(DINHEIRO.map((c) => [c.id, c.celula(total)])) }]
    : [];
  const chave = (l: Linha) => `${l.agrupamento}-${l.id ?? l.nome}`;

  return (
    <div className="flex flex-col gap-6">
      {aba === "todas" && (
        <BlocoDaTela titulo="Por unidade">
          <TabelaDeNumeros
            colunas={[{ id: "nome", rotulo: "Unidade", celula: (l) => l.nome }, ...DINHEIRO]}
            linhas={linhas.filter((l) => l.agrupamento === "unidade").sort(porBruto)}
            chave={chave}
            somas={somas}
          />
        </BlocoDaTela>
      )}
      <BlocoDaTela titulo="Por profissional">
        <TabelaDeNumeros
          colunas={[{ id: "nome", rotulo: "Profissional", celula: (l) => <Profissional l={l} query={query} /> }, ...DINHEIRO]}
          linhas={linhas.filter((l) => l.agrupamento === "profissional").sort(porBruto)}
          chave={chave}
          somas={somas}
        />
      </BlocoDaTela>
    </div>
  );
}

/** O nome abre a produção dele em Médicos; a etiqueta diz quem falta ligar ou revisar em Cadastros. */
function Profissional({ l, query }: { l: Linha; query: string }) {
  if (l.id === null) return <>{l.nome} <Status tom="erro" className="ml-1">sem cadastro ligado</Status></>;
  return (
    <>
      <Link href={levarSelecao(`/medicos/${l.id}`, query)} className="underline-offset-4 hover:underline">{l.nome}</Link>
      {l.eh_medico === null && <Status tom="atencao" className="ml-2">a revisar</Status>}
      {l.eh_medico === false && <Status tom="neutro" className="ml-2">não é médico</Status>}
    </>
  );
}

export default function Receita({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
