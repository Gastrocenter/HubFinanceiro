import { Suspense } from "react";
import Link from "next/link";
import { Lightbulb, ListChecks } from "lucide-react";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { carregarSugestoes, type SinaisComSugestao } from "@/cadastros/sinais";
import { valorExibido } from "@/cadastros/sugestoes-aplicaveis";
import type { UnidadeDoConvenio } from "@/cadastros/unidade-do-convenio";
import { pedeSoAtivos } from "@/sync/fila";
import { AbasDaTela } from "@/components/abas-da-tela";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Vazio } from "@/components/vazio";
import { aceitarSugestoes } from "./acoes";
import { TabelaDeCadastros, type LinhaDeCadastro } from "./tabela-de-cadastros";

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
  convenios: { unidade: UnidadeDoConvenio; unidade_nao_se_aplica: boolean } | null;
};

/** O documento e o nome de quem recebe o repasse: o banco garante um só documento e os dois juntos. */
function recebedorDe(p: Linha["profissionais"]) {
  const documento = p?.cnpj ?? p?.cpf;
  return documento && p?.razao_social ? { documento, nome: p.razao_social } : null;
}

type Filtros = { tipo?: string; filtro?: string };

const emUso = (l: Linha) => l.ativo && l.visto_na_ultima_sync;

type Filtro = {
  valor: string;
  rotulo: string;
  /** Só aparece neste tipo. */
  so?: Tipo;
  passa: (l: Linha) => boolean;
  vazio: { titulo: string; descricao: string };
};

/** O primeiro é o padrão. "Sem unidade" é onde a pendência de convênio sem unidade leva (issue 13): os mesmos registros. */
const FILTROS: Filtro[] = [
  { valor: "em-uso", rotulo: "Em uso", passa: emUso, vazio: { titulo: "Nenhum cadastro em uso", descricao: "Ainda não veio cadastro deste tipo do ProDoctor." } },
  {
    valor: "a-revisar",
    rotulo: "A revisar",
    passa: (l) => l.revisado_em === null,
    vazio: { titulo: "Nada a revisar", descricao: "Cadastro novo do ProDoctor aparece aqui na próxima sincronização." },
  },
  {
    valor: "sem-unidade",
    rotulo: "Sem unidade",
    so: "convenio",
    passa: (l) => emUso(l) && !l.convenios?.unidade && !l.convenios?.unidade_nao_se_aplica,
    vazio: { titulo: "Nenhum convênio esperando a unidade", descricao: "Convênio novo sem unidade reconhecível no nome aparece aqui na próxima sincronização." },
  },
  {
    valor: "sem-recebedor",
    rotulo: "Médicos sem CNPJ ou CPF",
    so: "profissional",
    passa: (l) => emUso(l) && l.profissionais?.eh_medico === true && recebedorDe(l.profissionais) === null,
    vazio: { titulo: "Todo médico tem CNPJ ou CPF", descricao: "O repasse de todos eles pode ir ao Omie." },
  },
  { valor: "todos", rotulo: "Todos, com os inativos", passa: () => true, vazio: { titulo: "Nenhum cadastro", descricao: "Ainda não veio cadastro deste tipo do ProDoctor." } },
];

const DESCRICAO: Record<Tipo, string> = {
  profissional: "Só quem é médico entra no ranking de Médicos. Sem o CNPJ ou CPF de quem recebe, o repasse não vai ao Omie.",
  convenio: "A unidade do convênio decide em que aba entram a receita e os repasses dele. Sem unidade, ele aparece só em Todas; se é assim mesmo, marque “Não se aplica” e ele para de avisar.",
  unidade: "Os locais de atendimento do ProDoctor.",
};

const href = (tipo: Tipo, filtro: string) => `/cadastros?${new URLSearchParams({ tipo, filtro })}`;

async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  await exigirAcesso("revisar_cadastros");
  const pedido = await busca;
  const tipo: Tipo = TIPOS.find((t) => t.valor === pedido.tipo)?.valor ?? "profissional";
  const filtros = FILTROS.filter((f) => !f.so || f.so === tipo);
  const filtro = filtros.find((f) => f.valor === pedido.filtro) ?? filtros[0];

  const db = criarClienteAdmin();
  const [todas, sugestoes] = await Promise.all([
    lerTudo<Linha>(
      (de, ate) =>
        db
          .from("de_para")
          .select(
            "id, empresa, codigo_origem, nome_origem, ativo, visto_na_ultima_sync, revisado_em, profissionais(id, eh_medico, cnpj, cpf, razao_social), convenios(unidade, unidade_nao_se_aplica)",
          )
          .eq("tipo", tipo)
          .order("nome_origem")
          .order("id")
          .range(de, ate)
          .returns<Linha[]>(),
      "ler cadastros",
    ),
    tipo === "profissional" ? carregarSugestoes(db) : new Map<number, SinaisComSugestao>(),
  ]);
  const aRevisar = todas.filter((l) => l.revisado_em === null);
  const comSugestao = aRevisar.filter((l) => sugestoes.get(l.id)?.sugestao);
  // Os em uso primeiro: inativo no meio da lista esconde o que importa.
  const linhas = todas.filter(filtro.passa).sort((a, b) => Number(emUso(b)) - Number(emUso(a)));
  const vendoARevisar = filtro.valor === "a-revisar";

  return (
    <Tela>
      <CabecalhoDaTela titulo="Cadastros" descricao="O que vem do ProDoctor e o que o Hub precisa saber de cada um. Criar e editar o cadastro continua no ProDoctor." />
      <AbasDaTela rotulo="Tipo de cadastro" atual={tipo} abas={TIPOS.map((t) => ({ ...t, href: `/cadastros?tipo=${t.valor}` }))}>
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-sm text-muted-foreground">{DESCRICAO[tipo]}</p>

          {aRevisar.length > 0 && !vendoARevisar && (
            <Alert variant="atencao">
              <ListChecks />
              <AlertTitle>{aRevisar.length === 1 ? "1 cadastro novo a revisar" : `${aRevisar.length} cadastros novos a revisar`}</AlertTitle>
              <AlertDescription>{tipo === "profissional" ? "Falta dizer quem é médico." : "Falta confirmar que estão certos."}</AlertDescription>
              <AlertAction>
                <Button asChild size="sm" variant="outline">
                  <Link href={href(tipo, "a-revisar")}>Revisar agora</Link>
                </Button>
              </AlertAction>
            </Alert>
          )}

          {vendoARevisar && comSugestao.length > 1 && (
            <FormularioDeAcao acao={aceitarSugestoes}>
              <Alert variant="atencao">
                <Lightbulb />
                <AlertTitle>O Hub sugere a resposta de {comSugestao.length} profissionais</AlertTitle>
                <AlertDescription>
                  {/* O que está na tela agora: a ação aplica só isto, e só se nada mudou (code-review item 6). */}
                  {comSugestao.map((l) => (
                    <input key={l.id} type="hidden" name="exibida" value={valorExibido(l.id, sugestoes.get(l.id)!.sugestao!)} />
                  ))}
                  <p>
                    {comSugestao.filter((l) => sugestoes.get(l.id)?.sugestao === "medico").length} médicos e{" "}
                    {comSugestao.filter((l) => sugestoes.get(l.id)?.sugestao === "nao_medico").length} não médicos, pela especialidade e pelo volume de
                    procedimentos. A sugestão de cada um está na lista abaixo.
                  </p>
                  <Label className="mt-2 flex items-center gap-2 font-normal">
                    <Checkbox name="confirmo" value="sim" required />
                    Conferi as sugestões da lista
                  </Label>
                  <BotaoDeEnvio size="sm" className="mt-3 w-fit">
                    Aceitar as {comSugestao.length} sugestões
                  </BotaoDeEnvio>
                </AlertDescription>
              </Alert>
            </FormularioDeAcao>
          )}

          {todas.length === 0 ? (
            <Vazio icone={ListChecks} titulo={filtro.vazio.titulo} descricao={filtro.vazio.descricao} />
          ) : (
            <TabelaDeCadastros
              key={`${tipo}-${filtro.valor}`}
              tipo={tipo}
              vazio={linhas.length === 0 ? `${filtro.vazio.titulo}. ${filtro.vazio.descricao}` : "Nenhum cadastro com esse texto."}
              filtros={
                <FiltroNoEndereco
                  rotulo="Mostrar"
                  atual={filtro.valor}
                  opcoes={filtros.map((f) => ({ valor: f.valor, rotulo: `${f.rotulo} (${todas.filter(f.passa).length})`, href: href(tipo, f.valor) }))}
                />
              }
              linhas={linhas.map((l) => ({
                id: l.id,
                nome: l.nome_origem,
                codigo: l.codigo_origem,
                situacao: situacaoDe(l, tipo),
                sinais: l.revisado_em === null ? (sugestoes.get(l.id) ?? null) : null,
                revisado: l.revisado_em !== null,
                medico: l.profissionais?.eh_medico ?? null,
                profissionalId: l.profissionais?.id ?? null,
                recebedor: recebedorDe(l.profissionais),
                unidade: l.convenios?.unidade ?? null,
                naoSeAplica: l.convenios?.unidade_nao_se_aplica ?? false,
              }))}
            />
          )}
        </div>
      </AbasDaTela>
    </Tela>
  );
}

/** Etiqueta da situação no ProDoctor; `null` é ativo (sem etiqueta). */
function situacaoDe(l: Linha, tipo: Tipo): LinhaDeCadastro["situacao"] {
  // O job pede só os ativos (o ProDoctor não diz o estado do usuário): fora da lista é inativo ou removido.
  if (!l.visto_na_ultima_sync && pedeSoAtivos(tipo)) return { tom: "neutro", texto: "Inativo ou removido no ProDoctor" };
  if (!l.visto_na_ultima_sync) return { tom: "erro", texto: "Sumiu do ProDoctor" };
  if (!l.ativo) return { tom: "neutro", texto: "Inativo no ProDoctor" };
  return null;
}

export default function Cadastros({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
