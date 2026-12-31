import "server-only";
import { jsonSchema, tool, type ToolSet } from "ai";
import { lerPacientesDasContas } from "@/contas/consultar-contas";
import { somarDias } from "@/contas/periodo";
import {
  ferramentasPara,
  podeUsarFerramenta,
  type Ferramenta,
} from "@/dominio/assistente";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { buscaPara } from "@/dominio/menu";
import { ehMes, hojeEmSaoPaulo, type Aba } from "@/dominio/selecao";
import type { Perfil } from "@/dominio/permissoes";
import { somarValores } from "@/dominio/valor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  contarPendenciasPorTipo,
  lerContasEmAberto,
  lerIndicadoresDoMes,
  lerReceitaDoMes,
  lerRepasseDoMes,
  lerSaudeDasSincronizacoes,
  mesCorrente,
} from "@/app/(hub)/dashboard/dados";

/**
 * As ferramentas de leitura do assistente (issue 43, ADR-0007).
 *
 * Toda leitura reusa a função da tela correspondente, para o número do chat ser o mesmo da tela. O portão de
 * permissão aparece duas vezes: a ferramenta só é enviada se o perfil pode usá-la, e o `execute` confere de novo
 * (defesa em profundidade, caso a lista seja montada errada um dia).
 *
 * Granularidade (D-8): linha a linha de contas e pendências, nunca nome de paciente, CPF, payload bruto ou chave.
 */
const ABA: Aba = "todas";

const SEM_PERMISSAO = { erro: "sem_permissao" } as const;

/** O mês pedido pelo modelo, se for válido; senão, o mês corrente em São Paulo. */
function mesPedido(mes: string | undefined): string {
  return mes !== undefined && ehMes(mes) ? mes : mesCorrente();
}

/**
 * Erro de leitura vira resposta para o modelo, que a transforma em "não consegui consultar". A mensagem técnica fica
 * só no log do servidor: ela pode citar tabela ou coluna, e o modelo a repetiria na tela.
 */
async function comSeguranca<T>(nome: Ferramenta, leitura: () => Promise<T>): Promise<T | { erro: "falha_na_leitura" }> {
  try {
    return await leitura();
  } catch (erro) {
    console.error(`assistente: falha na ferramenta ${nome}:`, erro instanceof Error ? erro.message : erro);
    return { erro: "falha_na_leitura" };
  }
}

export type FerramentasDoAssistente = {
  tools: ToolSet;
  /** Nomes chamados nesta conversa, para o rodapé "Consultou: …" e para a auditoria. */
  usadas: Set<Ferramenta>;
};

export function ferramentasDoAssistente(perfis: readonly Perfil[]): FerramentasDoAssistente {
  const permitidas = new Set(ferramentasPara(perfis));
  const usadas = new Set<Ferramenta>();
  const tools: ToolSet = {};
  const hoje = hojeEmSaoPaulo();

  const registrar = (ferramenta: Ferramenta) => usadas.add(ferramenta);

  if (permitidas.has("onde_ir")) {
    tools.onde_ir = tool({
      description:
        "Lista as telas do Hub que este usuário pode abrir, com o link. Use para responder 'onde eu faço isso'.",
      inputSchema: jsonSchema<{ assunto?: string }>({
        type: "object",
        properties: {
          assunto: { type: "string", description: "Assunto em uma palavra ou expressão: contas, repasse, conferência…" },
        },
        additionalProperties: false,
      }),
      execute: async ({ assunto }) => {
        registrar("onde_ir");
        if (!podeUsarFerramenta(perfis, "onde_ir")) return SEM_PERMISSAO;
        // A lista da busca: as telas do menu e as que só se abrem por dentro de outra (Categorias, Preparar Omie).
        const telas = buscaPara(perfis).flatMap((grupo) =>
          grupo.destinos.map((d) => ({ rotulo: d.rotulo, href: d.href, secao: grupo.titulo })),
        );
        const termo = (assunto ?? "").trim().toLowerCase();
        const encontradas = termo
          ? telas.filter((t) => `${t.rotulo} ${t.secao}`.toLowerCase().includes(termo))
          : telas;
        return { telas: encontradas.length > 0 ? encontradas : telas };
      },
    });
  }

  if (permitidas.has("pendencias")) {
    tools.pendencias = tool({
      description:
        "Pendências abertas da conferência: quantas são e uma amostra do que o Hub não conciliou com o ProDoctor.",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {}, additionalProperties: false }),
      execute: async () => {
        registrar("pendencias");
        if (!podeUsarFerramenta(perfis, "pendencias")) return SEM_PERMISSAO;
        return comSeguranca("pendencias", async () => {
          const db = criarClienteAdmin();
          const [contagem, lista] = await Promise.all([
            contarPendenciasPorTipo(),
            db
              .from("pendencias")
              .select("id, tipo, descricao, criado_em")
              .eq("estado", "aberta")
              .order("criado_em", { ascending: false })
              .order("id")
              .limit(20),
          ]);
          if (lista.error) throw new Error(lista.error.message);
          const exemplos = (lista.data ?? []).map((p) => ({
            id: p.id as number,
            tipo: p.tipo as string,
            descricao: p.descricao as string,
            abertaEm: p.criado_em as string,
          }));
          return {
            abertas: contagem.todas,
            semCategoria: contagem.semCategoria,
            exemplos,
            maisQueAmostra: Math.max(0, contagem.todas - exemplos.length),
          };
        });
      },
    });
  }

  if (permitidas.has("contas_em_aberto")) {
    tools.contas_em_aberto = tool({
      description:
        "Contas a pagar e a receber em aberto, incluindo as vencidas, até N dias à frente. Traz fornecedor, valor e vencimento.",
      inputSchema: jsonSchema<{ dias?: number; natureza?: "pagar" | "receber" }>({
        type: "object",
        properties: {
          dias: {
            type: "number",
            minimum: 1,
            maximum: 90,
            description: "Até quantos dias à frente olhar. Para 'hoje' use 1; para 'esta semana', 7.",
          },
          natureza: { type: "string", enum: ["pagar", "receber"], description: "Filtra só contas a pagar ou só a receber." },
        },
        additionalProperties: false,
      }),
      execute: async ({ dias, natureza }) => {
        registrar("contas_em_aberto");
        if (!podeUsarFerramenta(perfis, "contas_em_aberto")) return SEM_PERMISSAO;
        return comSeguranca("contas_em_aberto", async () => {
          const horizonte = Math.min(Math.max(Math.round(dias ?? 7), 1), 90);
          const ate = somarDias(hoje, horizonte);
          const contas = await lerContasEmAberto(ABA, hoje, ate);
          const filtradas = natureza ? contas.filter((c) => c.natureza === natureza) : contas;
          const ordenadas = [...filtradas].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
          const total = somarValores(ordenadas.map((c) => c.valor));
          const visiveis = ordenadas.slice(0, 30);
          // O nome de paciente não vai ao provedor de IA (ADR-0007 e ADR-0011): a tela mostra, o assistente não.
          const pacientes = await lerPacientesDasContas(criarClienteAdmin(), visiveis.map((c) => Number(c.id)));
          const mostradas = visiveis.map((c) => ({
            id: c.id,
            natureza: c.natureza,
            fornecedor: pacientes.has(Number(c.id)) ? "Paciente" : c.fornecedor,
            valor: formatarReais(c.valor),
            vencimento: c.vencimento,
            vencida: c.vencimento < hoje,
            categoria: c.categoria,
          }));
          return {
            aba: ABA,
            de: "todas as vencidas",
            ate,
            quantidade: ordenadas.length,
            total: formatarReais(total),
            contas: mostradas,
            restantes: Math.max(0, ordenadas.length - mostradas.length),
          };
        });
      },
    });
  }

  if (permitidas.has("repasses_do_mes")) {
    tools.repasses_do_mes = tool({
      description: "Total de repasse médico a pagar em um mês (AAAA-MM). Sem mês, usa o mês corrente.",
      inputSchema: jsonSchema<{ mes?: string }>({
        type: "object",
        properties: { mes: { type: "string", description: "Mês no formato AAAA-MM." } },
        additionalProperties: false,
      }),
      execute: async ({ mes }) => {
        registrar("repasses_do_mes");
        if (!podeUsarFerramenta(perfis, "repasses_do_mes")) return SEM_PERMISSAO;
        return comSeguranca("repasses_do_mes", async () => {
          const m = mesPedido(mes);
          const r = await lerRepasseDoMes(m, ABA);
          return { mes: r.mes, aba: ABA, titulos: r.titulos, total: formatarCentavos(r.centavos) };
        });
      },
    });
  }

  if (permitidas.has("receita_do_mes")) {
    tools.receita_do_mes = tool({
      description: "Receita de um mês (AAAA-MM): bruto, glosa, líquido e número de procedimentos. Sem mês, o corrente.",
      inputSchema: jsonSchema<{ mes?: string }>({
        type: "object",
        properties: { mes: { type: "string", description: "Mês no formato AAAA-MM." } },
        additionalProperties: false,
      }),
      execute: async ({ mes }) => {
        registrar("receita_do_mes");
        if (!podeUsarFerramenta(perfis, "receita_do_mes")) return SEM_PERMISSAO;
        return comSeguranca("receita_do_mes", async () => {
          const m = mesPedido(mes);
          const r = await lerReceitaDoMes(m, ABA);
          return {
            mes: r.mes,
            aba: ABA,
            bruto: formatarReais(r.bruto),
            glosa: formatarReais(r.glosa),
            liquido: formatarReais(r.liquido),
            procedimentos: r.procedimentos,
          };
        });
      },
    });
  }

  if (permitidas.has("indicadores_do_mes")) {
    tools.indicadores_do_mes = tool({
      description: "Indicadores do mês: margem, EBITDA, ticket médio, prazo de recebimento e taxa de glosa.",
      inputSchema: jsonSchema<{ mes?: string }>({
        type: "object",
        properties: { mes: { type: "string", description: "Mês no formato AAAA-MM." } },
        additionalProperties: false,
      }),
      execute: async ({ mes }) => {
        registrar("indicadores_do_mes");
        if (!podeUsarFerramenta(perfis, "indicadores_do_mes")) return SEM_PERMISSAO;
        return comSeguranca("indicadores_do_mes", async () => {
          const m = mesPedido(mes);
          const i = await lerIndicadoresDoMes(m, ABA);
          const reais = (v: bigint | null) => (v === null ? null : formatarCentavos(v));
          return {
            mes: i.mes,
            aba: ABA,
            bruto: reais(i.bruto),
            liquido: reais(i.liquido),
            glosa: reais(i.glosa),
            procedimentos: i.procedimentos,
            ticketMedio: reais(i.ticketMedio),
            taxaDeGlosa: i.taxaDeGlosa?.texto ?? null,
            receitaOperacional: reais(i.receitaOperacional),
            margemDeContribuicao: reais(i.margemDeContribuicao),
            percentualDeContribuicao: i.percentualDeContribuicao?.texto ?? null,
            margemLiquida: i.margemLiquida?.texto ?? null,
            ebitda: reais(i.ebitda),
            pontoDeEquilibrio: reais(i.pontoDeEquilibrio),
            pmrDias: i.pmrDias,
            profissionais: i.produtividade.profissionais,
            procedimentosPorProfissional: i.produtividade.procedimentosPorProfissional,
            premissas: i.premissas.map((p) => p.rotulo),
          };
        });
      },
    });
  }

  if (permitidas.has("saude_das_sincronizacoes")) {
    tools.saude_das_sincronizacoes = tool({
      description:
        "Se as sincronizações com o ProDoctor estão em dia. Use quando alguém perguntar por que um dado parece velho.",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {}, additionalProperties: false }),
      execute: async () => {
        registrar("saude_das_sincronizacoes");
        if (!podeUsarFerramenta(perfis, "saude_das_sincronizacoes")) return SEM_PERMISSAO;
        return comSeguranca("saude_das_sincronizacoes", async () => {
          const s = await lerSaudeDasSincronizacoes();
          return { total: s.total, paradas: s.paradas, emDia: s.paradas.length === 0 };
        });
      },
    });
  }

  return { tools, usadas };
}
