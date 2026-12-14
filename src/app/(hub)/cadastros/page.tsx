import { Suspense } from "react";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { carregarSugestoes, type SinaisComSugestao } from "@/cadastros/sinais";
import { valorExibido } from "@/cadastros/sugestoes-aplicaveis";
import { pedeSoAtivos } from "@/sync/fila";
import { aceitarSugestoes } from "./acoes";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { TabelaDeCadastros, type LinhaDeCadastro } from "./tabela-de-cadastros";
import { Lightbulb, ListChecks } from "lucide-react";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Vazio } from "@/components/vazio";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Pilulas } from "@/components/pilulas";
import { temPermissao } from "@/dominio/permissoes";
import { lerBusca, trechoParaIlike } from "@/cadastros/busca";
import { AbasDeCadastros } from "./abas-de-cadastros";
import type { UnidadeDoConvenio } from "@/cadastros/unidade-do-convenio";

const TIPOS = [
  { valor: "profissional", rotulo: "Profissionais" },
  { valor: "convenio", rotulo: "Convênios" },
  { valor: "unidade", rotulo: "Unidades" },
] as const;
type Tipo = (typeof TIPOS)[number]["valor"];

type Linha = {
  id: number;
  empresa: string;
  codigo_origem: string;
  nome_origem: string;
  ativo: boolean;
  visto_na_ultima_sync: boolean;
  revisado_em: string | null;
  profissionais: { id: number; eh_medico: boolean | null; cnpj: string | null; cpf: string | null; razao_social: string | null } | null;
  convenios: { unidade: UnidadeDoConvenio } | null;
};

/** O documento e o nome de quem recebe o repasse: o banco garante um só documento e os dois juntos. */
function recebedorDe(p: Linha["profissionais"]) {
  const documento = p?.cnpj ?? p?.cpf;
  return documento && p?.razao_social ? { documento, nome: p.razao_social } : null;
}

type Filtros = { tipo?: string; filtro?: string; q?: string };

/** "Sem unidade" só existe para convênio (issue 13): é onde a pendência de convênio sem unidade leva. */
type Filtro = "a-revisar" | "todos" | "sem-unidade";

const TEXTO_DO_FILTRO: Record<Filtro, { contagem: string; vazio: string; descricaoDoVazio: string }> = {
  "a-revisar": {
    contagem: "a revisar",
    vazio: "Nada a revisar",
    descricaoDoVazio: "Cadastro novo do ProDoctor aparece aqui na próxima sincronização.",
  },
  todos: { contagem: "no total", vazio: "Nenhum cadastro", descricaoDoVazio: "Ainda não veio cadastro deste tipo do ProDoctor." },
  "sem-unidade": {
    contagem: "sem unidade",
    vazio: "Todo convênio tem unidade",
    descricaoDoVazio: "Convênio novo sem unidade reconhecível no nome aparece aqui na próxima sincronização.",
  },
};

function href(tipo: Tipo, filtro: Filtro, q = "") {
  const busca = new URLSearchParams({ tipo, filtro });
  if (q) busca.set("q", q);
  return `/cadastros?${busca}`;
}

async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  const sessao = await exigirAcesso("revisar_cadastros");
  const filtros = await busca;
  const q = lerBusca(filtros);
  const tipo: Tipo = TIPOS.some((t) => t.valor === filtros.tipo) ? (filtros.tipo as Tipo) : "profissional";
  const filtro: Filtro =
    filtros.filtro === "todos" ? "todos" : filtros.filtro === "sem-unidade" && tipo === "convenio" ? "sem-unidade" : "a-revisar";
  const semUnidade = filtro === "sem-unidade";
  const soARevisar = filtro === "a-revisar";

  const db = criarClienteAdmin();
  const linhas = await lerTudo<Linha>((de, ate) => {
    let consulta = db
      .from("de_para")
      .select(
        `id, empresa, codigo_origem, nome_origem, ativo, visto_na_ultima_sync, revisado_em, profissionais(id, eh_medico, cnpj, cpf, razao_social), ${
          semUnidade ? "convenios!inner(unidade)" : "convenios(unidade)"
        }`,
      )
      .eq("tipo", tipo)
      .order("nome_origem")
      .order("id");
    if (soARevisar) consulta = consulta.is("revisado_em", null);
    if (q) consulta = consulta.ilike("nome_origem", trechoParaIlike(q));
    // Os mesmos da pendência: sem unidade e vistos na última sincronização.
    if (semUnidade) consulta = consulta.is("convenios.unidade", null).eq("visto_na_ultima_sync", true);
    return consulta.range(de, ate).returns<Linha[]>();
  }, "ler cadastros");
  const sugestoes = tipo === "profissional" ? await carregarSugestoes(db) : new Map<number, SinaisComSugestao>();
  const comSugestao = linhas.filter((l) => l.revisado_em === null && sugestoes.get(l.id)?.sugestao);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Cadastros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vindos do ProDoctor. Cadastro novo fica &quot;a revisar&quot; até alguém confirmar. Criar e editar continua no ProDoctor.
        </p>
      </header>

      <AbasDeCadastros
        atual={tipo}
        busca={q}
        acaoDaBusca="/cadastros"
        manter={{ tipo, filtro }}
        prepararOmie={temPermissao(sessao.perfis, "preparar_omie")}
      />
      <Pilulas
        rotulo="Situação do de-para"
        opcoes={[
          { href: href(tipo, "a-revisar", q), rotulo: "A revisar", ativa: soARevisar },
          { href: href(tipo, "todos", q), rotulo: "Todos", ativa: filtro === "todos" },
          ...(tipo === "convenio" ? [{ href: href(tipo, "sem-unidade", q), rotulo: "Sem unidade", ativa: semUnidade }] : []),
        ]}
      />

      <p className="text-sm text-muted-foreground">
        {linhas.length} {TEXTO_DO_FILTRO[filtro].contagem}
        {q && <> com &quot;{q}&quot; no nome</>}
      </p>
      {tipo === "convenio" && (
        <p className="mt-1 text-sm text-muted-foreground">
          A unidade do convênio separa a receita e os repasses nas abas Stella Central e Sabin. Convênio sem
          unidade aparece só na aba Todas.
        </p>
      )}

      {comSugestao.length > 0 && (
        <FormularioDeAcao acao={aceitarSugestoes} className="mt-4">
          <Alert variant="atencao">
          <Lightbulb />
          <AlertTitle>Sugestões do Hub para {comSugestao.length} profissionais</AlertTitle>
          <AlertDescription>
          {/* O que está na tela agora: a ação aplica só isto, e só se nada mudou (code-review item 6). */}
          {comSugestao.map((l) => (
            <input key={l.id} type="hidden" name="exibida" value={valorExibido(l.id, sugestoes.get(l.id)!.sugestao!)} />
          ))}
          <p>
            {comSugestao.filter((l) => sugestoes.get(l.id)?.sugestao === "medico").length} médicos e{" "}
            {comSugestao.filter((l) => sugestoes.get(l.id)?.sugestao === "nao_medico").length} não médicos, pela especialidade
            e pelo volume de procedimentos. Confira a coluna &quot;Sugestão&quot; antes de aceitar.
          </p>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" name="confirmo" value="sim" required className="size-4 accent-primary" />
            Conferi as sugestões e quero aplicá-las com o meu usuário
          </label>
          <BotaoDeEnvio className="mt-3 w-fit">Aceitar {comSugestao.length} sugestões</BotaoDeEnvio>
          </AlertDescription>
          </Alert>
        </FormularioDeAcao>
      )}

      {linhas.length === 0 ? (
        <Vazio
          icone={ListChecks}
          titulo={TEXTO_DO_FILTRO[filtro].vazio}
          descricao={TEXTO_DO_FILTRO[filtro].descricaoDoVazio}
        />
      ) : (
        <TabelaDeCadastros
          key={tipo}
          tipo={tipo}
          linhas={linhas.map((l) => ({
            id: l.id,
            nome: l.nome_origem,
            codigo: `${l.empresa}:${l.codigo_origem}`,
            situacao: situacaoDe(l, tipo),
            sinais: sugestoes.get(l.id) ?? null,
            revisado: l.revisado_em !== null,
            medico: l.profissionais?.eh_medico ?? null,
            profissionalId: l.profissionais?.id ?? null,
            recebedor: recebedorDe(l.profissionais),
            unidade: l.convenios?.unidade ?? null,
          }))}
        />
      )}
    </div>
  );
}

/** Etiqueta da situação no ProDoctor; `null` é ativo (sem etiqueta). */
function situacaoDe(l: Linha, tipo: Tipo): LinhaDeCadastro["situacao"] {
  // O job pede só os ativos (o ProDoctor não diz o estado do usuário): fora da lista é inativo ou removido.
  if (!l.visto_na_ultima_sync && pedeSoAtivos(tipo)) return { tom: "neutro", texto: "Inativo ou removido no ProDoctor" };
  if (!l.visto_na_ultima_sync) return { tom: "erro", texto: "Sumiu do ProDoctor" };
  if (!l.ativo) return { tom: "neutro", texto: "Inativo" };
  return null;
}

export default function Cadastros({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
