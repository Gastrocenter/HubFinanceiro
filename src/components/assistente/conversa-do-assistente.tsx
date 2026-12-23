"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import {
  ArrowUp,
  CalendarClock,
  Check,
  Copy,
  ListChecks,
  RefreshCcw,
  Sparkles,
  Square,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Raciocinio } from "@/components/ai-elements/reasoning";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { ehFerramenta } from "@/dominio/assistente";
import { CONSULTANDO, cartaoDaFerramenta } from "@/dominio/resultado-do-assistente";
import { ehLinkInterno, mensagemDeErroDoAssistente } from "@/dominio/texto-do-assistente";
import { CartaoDeResultado } from "./cartao-de-resultado";
import { useAssistente } from "./provedor-do-assistente";

/** O caso de uso principal (issue 43): o que fazer hoje, o que vence e como está o mês. */
const SUGESTOES: { texto: string; Icone: LucideIcon }[] = [
  { texto: "O que eu preciso resolver hoje?", Icone: ListChecks },
  { texto: "Quais contas vencem esta semana?", Icone: CalendarClock },
  { texto: "Como está a receita do mês?", Icone: TrendingUp },
];

const TEXTO_MAXIMO = 2_000;

const textoDa = (mensagem: UIMessage) =>
  mensagem.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n\n");

/**
 * Link na resposta: caminho do Hub navega sem recarregar; qualquer outro vira texto. O modelo não decide para onde a
 * pessoa vai fora do Hub.
 */
function LinkDaResposta({ href, children }: ComponentProps<"a">) {
  if (typeof href === "string" && ehLinkInterno(href)) {
    return (
      <Link href={href} className="font-medium underline underline-offset-2">
        {children}
      </Link>
    );
  }
  return <span>{children}</span>;
}

const COMPONENTES_DA_RESPOSTA = { a: LinkDaResposta };

function Inicio({ nome, onEscolher }: { nome: string | null; onEscolher: (texto: string) => void }) {
  const primeiro = nome?.trim().split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-5 py-6">
      <div className="flex flex-col gap-2">
        <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground">
          <Sparkles className="size-4" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">{primeiro ? `Como posso ajudar, ${primeiro}?` : "Como posso ajudar?"}</h2>
        <p className="text-sm text-muted-foreground">
          Consulto as telas do Hub e respondo com os números delas. Só leio: pagar, aprovar e enviar ao Omie continuam
          com você.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {SUGESTOES.map(({ texto, Icone }) => (
          <button
            key={texto}
            type="button"
            onClick={() => onEscolher(texto)}
            className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}

function CopiarResposta({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <MessageAction
      tooltip={copiado ? "Copiado" : "Copiar"}
      onClick={() => {
        void navigator.clipboard.writeText(texto).then(() => {
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1500);
        });
      }}
    >
      {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
    </MessageAction>
  );
}

/** As partes da resposta na ordem em que chegaram: raciocínio, consultas (com o cartão) e texto. */
function Resposta({
  mensagem,
  emAndamento,
  ultima,
  onRefazer,
}: {
  mensagem: UIMessage;
  emAndamento: boolean;
  ultima: boolean;
  onRefazer: () => void;
}) {
  const texto = textoDa(mensagem);
  return (
    <Message from="assistant" className="max-w-full">
      <MessageContent className="w-full gap-3">
        {mensagem.parts.map((parte, i) => {
          const chave = `${mensagem.id}-${i}`;
          if (parte.type === "reasoning") {
            if (parte.text.trim() === "") return null;
            return (
              <Raciocinio key={chave} texto={parte.text} pensando={emAndamento && parte.state === "streaming"} />
            );
          }
          if (isToolUIPart(parte)) {
            const nome = getToolName(parte);
            if (!ehFerramenta(nome)) return null;
            if (parte.state === "output-available") {
              const cartao = cartaoDaFerramenta(nome, parte.output);
              return cartao ? <CartaoDeResultado key={chave} cartao={cartao} /> : null;
            }
            if (parte.state === "output-error") {
              return (
                <p key={chave} className="text-sm text-destructive">
                  Não consegui consultar agora.
                </p>
              );
            }
            return (
              <Shimmer key={chave} className="text-sm" duration={1.2}>
                {`${CONSULTANDO[nome]}…`}
              </Shimmer>
            );
          }
          if (parte.type === "text") {
            return (
              <MessageResponse key={chave} components={COMPONENTES_DA_RESPOSTA} className="text-sm leading-relaxed">
                {parte.text}
              </MessageResponse>
            );
          }
          return null;
        })}
      </MessageContent>
      {!emAndamento && texto !== "" && (
        <MessageActions className="-ml-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
          <CopiarResposta texto={texto} />
          {ultima && (
            <MessageAction tooltip="Gerar de novo" onClick={onRefazer}>
              <RefreshCcw aria-hidden />
            </MessageAction>
          )}
        </MessageActions>
      )}
    </Message>
  );
}

function CaixaDePergunta({
  ocupado,
  onEnviar,
  onParar,
}: {
  ocupado: boolean;
  onEnviar: (texto: string) => void;
  onParar: () => void;
}) {
  const [entrada, setEntrada] = useState("");
  const enviar = () => {
    if (entrada.trim() === "" || ocupado) return;
    onEnviar(entrada.trim());
    setEntrada("");
  };

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        enviar();
      }}
    >
      <InputGroup className="rounded-2xl bg-card shadow-xs">
        <label htmlFor="pergunta-ao-assistente" className="sr-only">
          Pergunte ao assistente
        </label>
        <InputGroupTextarea
          id="pergunta-ao-assistente"
          value={entrada}
          onChange={(evento) => setEntrada(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && !evento.shiftKey && !evento.nativeEvent.isComposing) {
              evento.preventDefault();
              enviar();
            }
          }}
          placeholder="Pergunte sobre contas, repasses, receita…"
          rows={1}
          maxLength={TEXTO_MAXIMO}
          className="max-h-40 min-h-11 px-3.5 pt-3"
        />
        <InputGroupAddon align="block-end" className="justify-between">
          <span className="text-xs text-muted-foreground">Enter envia · Shift+Enter quebra a linha</span>
          {ocupado ? (
            <InputGroupButton size="icon-sm" variant="outline" className="rounded-full" onClick={onParar} aria-label="Parar resposta">
              <Square className="fill-current" aria-hidden />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              type="submit"
              size="icon-sm"
              variant="default"
              className="rounded-full"
              disabled={entrada.trim() === ""}
              aria-label="Enviar pergunta"
            >
              <ArrowUp aria-hidden />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}

/**
 * A conversa com o assistente (issue 43, ADR-0007), no painel lateral ou na página. As duas leem a mesma conversa,
 * do `ProvedorDoAssistente`.
 */
export function ConversaDoAssistente({ nome, variante }: { nome: string | null; variante: "painel" | "pagina" }) {
  const { chat } = useAssistente();
  const { messages, sendMessage, status, stop, error, clearError, regenerate } = useChat({ chat });
  const ocupado = status === "submitted" || status === "streaming";
  const ultimaId = messages.at(-1)?.id;

  const enviar = (texto: string) => {
    clearError();
    void sendMessage({ text: texto });
  };

  const largura = variante === "pagina" ? "mx-auto w-full max-w-3xl" : "w-full";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation className="min-h-0" aria-label="Conversa com o assistente">
        <ConversationContent className={cn(largura, "gap-6 px-4 pb-6")}>
          {messages.length === 0 ? (
            <Inicio nome={nome} onEscolher={enviar} />
          ) : (
            messages.map((mensagem) =>
              mensagem.role === "user" ? (
                <Message key={mensagem.id} from="user">
                  <MessageContent className="rounded-2xl whitespace-pre-wrap">{textoDa(mensagem)}</MessageContent>
                </Message>
              ) : (
                <Resposta
                  key={mensagem.id}
                  mensagem={mensagem}
                  ultima={mensagem.id === ultimaId}
                  emAndamento={ocupado && mensagem.id === ultimaId}
                  onRefazer={() => void regenerate()}
                />
              ),
            )
          )}
          {status === "submitted" && messages.at(-1)?.role === "user" && (
            <Shimmer className="text-sm" duration={1.2}>
              Pensando…
            </Shimmer>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {mensagemDeErroDoAssistente(error.message)}
                <Button variant="outline" size="sm" onClick={() => void regenerate()}>
                  Tentar de novo
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </ConversationContent>
        <ConversationScrollButton aria-label="Ir para o fim da conversa" />
      </Conversation>

      <div className={cn(largura, "flex flex-col gap-1.5 px-4 pt-2 pb-4")}>
        <CaixaDePergunta ocupado={ocupado} onEnviar={enviar} onParar={() => void stop()} />
        <p className="text-center text-[11px] text-muted-foreground">
          Respostas geradas por IA a partir das telas do Hub. Confira na tela antes de decidir.
        </p>
      </div>
    </div>
  );
}
