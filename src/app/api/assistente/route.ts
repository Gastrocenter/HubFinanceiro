import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { ferramentasDoAssistente } from "@/assistente/ferramentas";
import { podePerguntarAgora } from "@/assistente/limite";
import { assistenteConfigurado, modeloDoAssistente, OPCOES_DO_GATEWAY } from "@/assistente/modelo";
import { promptDoAssistente } from "@/assistente/prompt";
import { decidirAcesso } from "@/dominio/acesso";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { registrarAuditoria } from "@/lib/auditoria";
import { carregarSessao } from "@/lib/sessao";

/** Uma resposta com ferramentas pode passar de 30 s; o limite do plano da Vercel decide o teto real. */
export const maxDuration = 60;

/** Quantas mensagens da conversa vão ao modelo e o teto de cada texto (custo e contexto). */
const MENSAGENS_NO_CONTEXTO = 20;
const TEXTO_MAXIMO = 2_000;

const resposta = (corpo: unknown, status: number) => Response.json(corpo, { status });

/** A última pergunta do usuário, que vira o evento de auditoria e a contagem do limite. */
function perguntaDe(mensagens: readonly UIMessage[]): string {
  const ultima = [...mensagens].reverse().find((m) => m.role === "user");
  if (!ultima) return "";
  return ultima.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

/**
 * Limpa a conversa que veio do navegador antes de ir ao modelo.
 *
 * Só passam mensagens de usuário e assistente, e só o texto delas: uma mensagem de "sistema" ou um resultado de
 * ferramenta montado no navegador furaria o escopo do prompt (D-10) ou poria número falso no contexto. Os números
 * sempre vêm de ferramentas chamadas nesta requisição. Também corta a conversa e cada texto no teto de custo.
 */
function limitarMensagens(mensagens: readonly UIMessage[]): UIMessage[] {
  return mensagens
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-MENSAGENS_NO_CONTEXTO)
    .map((m) => ({
      ...m,
      parts: m.parts
        .filter((p) => p.type === "text")
        .map((p) => (p.text.length > TEXTO_MAXIMO ? { ...p, text: p.text.slice(0, TEXTO_MAXIMO) } : p)),
    }))
    .filter((m) => m.parts.length > 0);
}

/**
 * POST do chat (issue 43, ADR-0007).
 *
 * A sessão vem do Supabase pelo cookie, igual às páginas. A chave do provedor nunca sai do servidor, e o modelo só
 * recebe as ferramentas que o perfil pode usar. Não há histórico persistido: cada requisição traz as mensagens.
 */
export async function POST(req: Request) {
  try {
    const sessao = await carregarSessao();
    const decisao = decidirAcesso(sessao, "usar_assistente");
    if (decisao.tipo === "redirecionar") return resposta({ erro: "Entre no Hub para usar o assistente." }, 401);
    if (decisao.tipo === "negado" || !sessao) return resposta({ erro: "Seu perfil não tem acesso ao assistente." }, 403);
    if (!assistenteConfigurado()) return resposta({ erro: "O assistente ainda não foi configurado neste ambiente." }, 503);

    const corpo = (await req.json().catch(() => null)) as { messages?: unknown } | null;
    if (!Array.isArray(corpo?.messages) || corpo.messages.length === 0) {
      return resposta({ erro: "Nenhuma mensagem para responder." }, 400);
    }
    const validadas = await safeValidateUIMessages({ messages: corpo.messages });
    if (!validadas.success) return resposta({ erro: "Mensagens em formato inválido." }, 400);
    const mensagens = limitarMensagens(validadas.data);
    const pergunta = perguntaDe(mensagens);
    if (pergunta === "") return resposta({ erro: "A mensagem está vazia." }, 400);

    if (!(await podePerguntarAgora(sessao.usuarioId))) {
      return resposta({ erro: "Limite de 30 perguntas por hora. Tente de novo mais tarde." }, 429);
    }

    await registrarAuditoria({ usuarioId: sessao.usuarioId, acao: "assistente_pergunta", detalhes: { pergunta } });

    const { tools, usadas } = ferramentasDoAssistente(sessao.perfis);
    const modelo = modeloDoAssistente();
    const resultado = streamText({
      model: modelo,
      instructions: promptDoAssistente({ nome: sessao.nome, hoje: hojeEmSaoPaulo() }),
      messages: await convertToModelMessages(mensagens),
      tools,
      stopWhen: isStepCount(6),
      // Modelos abertos raciocinam antes de responder, e o raciocínio conta no teto de saída. O tamanho curto da
      // resposta é pedido no prompt; o teto só evita uma resposta sem fim.
      maxOutputTokens: 4_000,
      // Baixa para seguir as regras do prompt (número só de ferramenta) sem variar a cada pergunta.
      temperature: 0.2,
      providerOptions: { gateway: OPCOES_DO_GATEWAY },
      maxRetries: 2,
      // Sem isto o SDK loga o erro inteiro, com o corpo da requisição (a conversa). Fica só a mensagem.
      onError: ({ error }) => console.error("assistente:", error instanceof Error ? error.message : "erro no modelo"),
    });

    // A resposta completa não é gravada (D-13): só a pergunta, as ferramentas usadas e o custo em tokens.
    Promise.resolve(resultado.totalUsage)
      .then((uso) =>
        registrarAuditoria({
          usuarioId: sessao.usuarioId,
          acao: "assistente_resposta",
          detalhes: {
            pergunta,
            modelo,
            ferramentas: [...usadas],
            tokensEntrada: uso.inputTokens ?? null,
            tokensSaida: uso.outputTokens ?? null,
          },
        }),
      )
      .catch(() => {});

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: resultado.stream }),
    });
  } catch (erro) {
    // Sem a pergunta no log: ela pode ter dado financeiro.
    console.error("assistente:", erro instanceof Error ? erro.message : erro);
    return resposta({ erro: "Não foi possível responder agora. Tente de novo." }, 500);
  }
}
