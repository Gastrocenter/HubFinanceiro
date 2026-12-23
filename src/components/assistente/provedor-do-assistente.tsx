"use client";

import { createContext, useContext, useState } from "react";
import { Chat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";

/**
 * Uma conversa só para o Hub inteiro (issue 43): o painel lateral e a página /assistente leem a mesma, e ela continua
 * enquanto a pessoa navega entre telas. Nada é gravado: recarregou a página, a conversa some (ADR-0007).
 */
type Assistente = {
  chat: Chat<UIMessage>;
  aberto: boolean;
  abrir: (aberto: boolean) => void;
  /** Começa outra conversa, trocando a instância (cancela uma resposta em andamento). */
  novaConversa: () => void;
};

const Contexto = createContext<Assistente | null>(null);

const novoChat = () => new Chat<UIMessage>({ transport: new DefaultChatTransport({ api: "/api/assistente" }) });

export function ProvedorDoAssistente({ children }: { children: React.ReactNode }) {
  const [chat, setChat] = useState(novoChat);
  const [aberto, abrir] = useState(false);

  const novaConversa = () => {
    void chat.stop();
    setChat(novoChat());
  };

  return <Contexto.Provider value={{ chat, aberto, abrir, novaConversa }}>{children}</Contexto.Provider>;
}

export function useAssistente(): Assistente {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useAssistente fora do ProvedorDoAssistente.");
  return valor;
}
