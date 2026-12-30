import { Suspense } from "react";
import {
  ACOES_DE_QUEM_NAO_ENTROU,
  alvoDoEvento,
  camposDoEvento,
  codigosDoEvento,
  quemFez,
  rotuloDaAcao,
  type NomesDaAuditoria,
} from "@/admin/descrever-auditoria";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { formatarDataHora } from "@/dominio/formatar-data";
import { primeiro, type Busca } from "@/dominio/selecao";
import { lerTudo } from "@/lib/ler-tudo";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { TabelaDeAuditoria } from "./tabela-de-auditoria";

type Banco = ReturnType<typeof criarClienteAdmin>;
type Linha = { id: number; ocorrido_em: string; usuario_id: string | null; acao: string; entidade: string | null; entidade_id: string | null; detalhes: unknown };

const MOSTRADOS = 300;
const CADASTROS = ["profissional", "convenio", "unidade"];

async function lerEventos(db: Banco, quem: string): Promise<Linha[]> {
  let consulta = db.from("auditoria").select("id, ocorrido_em, usuario_id, acao, entidade, entidade_id, detalhes");
  if (quem === "pessoas") consulta = consulta.or(`usuario_id.not.is.null,acao.in.(${ACOES_DE_QUEM_NAO_ENTROU.join(",")})`);
  else if (quem === "hub") consulta = consulta.is("usuario_id", null).not("acao", "in", `(${ACOES_DE_QUEM_NAO_ENTROU.join(",")})`);
  else if (quem !== "tudo") consulta = consulta.eq("usuario_id", quem);
  const { data, error } = await consulta.order("ocorrido_em", { ascending: false }).order("id", { ascending: false }).limit(MOSTRADOS);
  if (error) throw new Error(`ler a auditoria: ${error.message}`);
  return (data ?? []) as Linha[];
}

/** O log guarda códigos; a tela mostra nomes. Só busca o que os eventos lidos citam. */
async function lerNomes(db: Banco, eventos: Linha[], usuarios: ReadonlyMap<string, string>): Promise<NomesDaAuditoria> {
  const codigos = [...new Set(eventos.flatMap((e) => codigosDoEvento(e.detalhes).map((c) => c.codigo)))];
  const cadastros = [...new Set(eventos.flatMap((e) => (e.entidade && e.entidade_id && CADASTROS.includes(e.entidade) ? [e.entidade_id] : [])))];
  const [doOmie, doProDoctor] = await Promise.all([
    codigos.length === 0
      ? []
      : lerTudo<{ app: string; codigo_omie: string; descricao: string | null }>(
          (de, ate) =>
            db
              .from("omie_registros")
              .select("app, codigo_omie, descricao")
              .in("tipo", ["categoria", "departamento", "conta_corrente", "cliente"])
              .in("codigo_omie", codigos)
              .order("app")
              .order("tipo")
              .order("codigo_omie")
              .range(de, ate),
          "nomes do Omie na auditoria",
        ),
    cadastros.length === 0
      ? []
      : lerTudo<{ tipo: string; codigo_origem: string; nome_origem: string }>(
          (de, ate) => db.from("de_para").select("tipo, codigo_origem, nome_origem").in("codigo_origem", cadastros).order("id").range(de, ate),
          "nomes dos cadastros na auditoria",
        ),
  ]);
  return {
    usuarios,
    omie: new Map(doOmie.flatMap((r) => (r.descricao ? [[`${r.app}|${r.codigo_omie}`, r.descricao] as const] : []))),
    cadastros: new Map(doProDoctor.map((r) => [`${r.tipo}|${r.codigo_origem}`, r.nome_origem])),
  };
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  await exigirAcesso("ver_auditoria");
  const pedido = primeiro(await busca, "quem") ?? "";
  const usuarios = await lerNomesDosUsuarios();
  const quem = pedido === "hub" || pedido === "tudo" || usuarios.has(pedido) ? pedido : "pessoas";
  const db = criarClienteAdmin();
  const eventos = await lerEventos(db, quem);
  const nomes = await lerNomes(db, eventos, usuarios);

  const opcoes = [
    { valor: "pessoas", rotulo: "Todas as pessoas" },
    ...[...usuarios].map(([valor, rotulo]) => ({ valor, rotulo })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR")),
    { valor: "hub", rotulo: "O Hub, sozinho" },
    { valor: "tudo", rotulo: "Pessoas e Hub" },
  ].map((o) => ({ ...o, href: o.valor === "pessoas" ? "/admin/auditoria" : `/admin/auditoria?quem=${o.valor}` }));

  return (
    <Tela>
      <CabecalhoDaTela
        titulo="Auditoria"
        descricao={`Quem fez o quê no Hub, e quando.${eventos.length === MOSTRADOS ? ` As ${MOSTRADOS} ações mais recentes.` : ""} Nada aqui pode ser apagado nem editado.`}
      />
      <TabelaDeAuditoria
        filtros={<FiltroNoEndereco rotulo="Quem fez" atual={quem} opcoes={opcoes} />}
        eventos={eventos.map((e) => ({
          id: e.id,
          quando: e.ocorrido_em,
          quandoTexto: formatarDataHora(e.ocorrido_em),
          acao: rotuloDaAcao(e.acao),
          alvo: alvoDoEvento(e, nomes),
          usuario: ACOES_DE_QUEM_NAO_ENTROU.includes(e.acao) ? "Sem entrar" : quemFez(e.usuario_id, usuarios),
          campos: camposDoEvento(e.detalhes, nomes),
          tecnico: JSON.stringify({ acao: e.acao, entidade: e.entidade, entidade_id: e.entidade_id, detalhes: e.detalhes }, null, 2),
        }))}
      />
    </Tela>
  );
}

export default function Auditoria({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
