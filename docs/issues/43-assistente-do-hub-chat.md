# 43 — Assistente do Hub: chat de leitura com ferramentas

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 22 (fechada) · **Origem:** sessão de grilling em 09/12/2026 ([spec](../specs/assistente-do-hub.md), [ADR-0007](../adr/0007-assistente-e-lgpd.md))

## Contexto

Quem entra no Hub precisa abrir Painel, Conferência, Contas e Repasses para descobrir o que fazer hoje. O assistente responde "o que eu preciso resolver e onde eu vou" em uma frase, com o número vindo do banco e o link da tela.

Ferramentas, não RAG: os dados são estruturados. Somente leitura: pagar, aprovar e enviar ao Omie continuam sendo atos humanos.

## O que construir

**Domínio (puro e testado):**
- `src/dominio/assistente.ts`: lista das sete ferramentas, a permissão de dados de cada uma, `ferramentasPara(perfis)`, `podeUsarFerramenta`, limite de 30/h.
- `src/dominio/texto-do-assistente.ts`: parser de resposta (negrito, item de lista, link interno; link externo e `javascript:` viram texto).

**Permissão e menu:**
- ação `usar_assistente` em `permissoes.ts`, para admin, financeiro e aprovador;
- item "Assistente" em Geral (`/assistente`), com palavras na busca rápida e ícone.

**Servidor:**
- `src/assistente/prompt.ts` (persona restrita ao Hub, regras, vocabulário do `GLOSSARY.md`);
- `src/assistente/modelo.ts` (`server-only`, Anthropic `claude-opus-5-5` padrão, `ASSISTENTE_PROVEDOR`/`ASSISTENTE_MODELO`/`ASSISTENTE_BASE_URL`);
- `src/assistente/limite.ts` (conta `assistente_pergunta` na auditoria);
- `src/assistente/ferramentas.ts` (sete leituras reusando `painel/dados.ts` e `pendencias`);
- `POST /api/assistente`: sessão, perfil, limite, `streamText`, auditoria e stream.

**Tela:**
- `/assistente` com `exigirAcesso("usar_assistente")`, `useChat`, streaming, sugestões, "Nova conversa" e rodapé "Consultou: …".

## Fora

- Escrita (pagar, aprovar, resolver pendência, enviar ao Omie).
- Histórico persistido.
- RAG sobre documentos.
- ⌘K, widget flutuante, upload e voz.

## A verificar ao começar

- `lerContasEmAberto` inclui vencidas desde 2000: é o que "o que tenho para fazer" precisa, e o horizonte `dias` limita o futuro.
- A aba do assistente é sempre **Todas**. Se o número divergir da tela na aba Stella, a resposta precisa dizer que é a soma das duas unidades.
- O provedor precisa de `ANTHROPIC_API_KEY` (ou `OPENAI_API_KEY` com `ASSISTENTE_PROVEDOR=openai`, ou `ASSISTENTE_API_KEY`); sem ela a rota responde 503.

## Critérios de aceite (v1)

- [x] `/assistente` no menu Geral para admin, financeiro e aprovador; restrito redirecionado para `/sem-acesso`.
- [x] Cada ferramenta exige a permissão da tela que lê, e o modelo só recebe as permitidas.
- [x] Contas e pendências vêm linha a linha; nenhum dado de paciente (ADR-0005).
- [x] Nenhuma ferramenta de escrita na rota.
- [x] Auditoria guarda pergunta, ferramentas e tokens; não guarda a resposta.
- [x] 30 perguntas/hora por usuário; a 31ª responde 429.
- [x] `npm run check` verde.

### Falta (manual, com a chave real)

A rota ainda não falou com o modelo. Desde 23/12/2026 ela usa o AI Gateway: na Vercel autentica pelo OIDC do projeto; localmente precisa de `AI_GATEWAY_API_KEY`.

- [ ] Criar uma chave do AI Gateway para o desenvolvimento e pôr em `.env.local`.
- [ ] Rodar o teste das perguntas reais com 3 ou 4 modelos abertos e fixar o padrão em `src/assistente/modelo.ts`.
- [ ] Resposta em streaming, com link interno clicável e cartão de resultado (testar as três sugestões).
- [ ] Número dos cartões igual ao da tela correspondente (aba Todas).
- [ ] Pergunta fora do escopo recusada em uma frase.

A fase 2 (escrita com confirmação) fica para uma issue própria, com a lição da ADR-0007: julgamento humano no meio.

## Comments

- 09/12/2026 — Grilling com o usuário fechou 15 decisões (D-1…D-15 na spec). Entre elas: ferramentas em vez de RAG, somente leitura, `/assistente` no menu, sem histórico, modelo atrás de abstração, 30 msg/h na auditoria e ADR antes do código.
- 09/12/2026 — Fase 1 entregue. `npm run check` verde (typecheck, ESLint e 541 testes unitários). Falta validar em produção com a chave real.
- 09/12/2026 — Modelo padrão trocado para Claude Opus 5.5 (`claude-opus-5-5`, Anthropic) a pedido do usuário. OpenAI continua disponível via `ASSISTENTE_PROVEDOR=openai`.
- 09/12/2026 — Revisão antes do teste real:
  - **Teto de saída:** o Opus 5.5 sempre raciocina, e o raciocínio conta no teto. O teto subiu de 900 para 4.000 tokens e o esforço ficou em `low`; o tamanho curto continua pedido no prompt.
  - **`temperature`:** removido, porque o modelo não aceita parâmetro de amostragem.
  - **Mensagens do navegador:** a rota valida o formato (`safeValidateUIMessages`) e só aceita texto de usuário e assistente. Uma mensagem de "sistema" ou um resultado de ferramenta forjado não chega ao modelo.
  - **Erro de leitura:** a ferramenta devolve só `{ erro: "falha_na_leitura" }`; a mensagem técnica vai para o log do servidor.
  - **Erros na tela:** o alerta mostra o motivo da rota (limite por hora, não configurado); erro do provedor continua com a frase genérica.
  - Status voltou a `ready-for-human`: os critérios que dependem do modelo foram para "Falta (manual)".
- 23/12/2026 — Modelos abertos e tela nova, decididos com o usuário:
  - **Modelo:** sai a Anthropic, entra um modelo de pesos abertos pelo AI Gateway da Vercel (`deepseek/deepseek-v4.1-flash` provisório, `alibaba/qwen4-35b-a3b` de reserva), sempre com `disallowPromptTraining`. Saem `@ai-sdk/anthropic` e `@ai-sdk/openai`. ADR-0007 itens 5 e 6 atualizados.
  - **Onde aparece:** painel à direita em qualquer tela, pelo ícone ✦ do topo ou ⌘J / Ctrl+J. O painel não é modal (a tela continua usável e o link da resposta navega sem fechá-lo). A página `/assistente` continua, como tela cheia da mesma conversa.
  - **Componentes:** AI Elements (shadcn, `registry.ai-sdk.dev`) enxutos em `src/components/ai-elements/`: conversa com rolagem que acompanha a resposta, mensagem em markdown (Streamdown sem HTML cru), raciocínio recolhível e brilho de "Pensando…". A caixa de pergunta usa o `InputGroup` do projeto.
  - **Cartões de resultado:** cada ferramenta vira um cartão com os números da própria leitura (`src/dominio/resultado-do-assistente.ts`, testado). O modelo só resume; o rodapé "Consultou: …" saiu. O parser de markdown caseiro saiu.
