# Assistente do Hub — chat de leitura sobre os dados

Status: implementado (fase 1), falta teste com a chave real · **Depende de:** 22 (fechada) · **Origem:** sessão de grilling em 09/12/2026

Decisões de LGPD em [ADR-0007](../adr/0007-assistente-e-lgpd.md). Issues: [43](../issues/43-assistente-do-hub-chat.md).

## 1. Problema

Quem entra no Hub precisa abrir quatro telas para descobrir o que fazer hoje: Painel, Conferência, Contas e Repasses. A pergunta real é uma só: **"o que eu preciso resolver e onde eu vou?"**. O objetivo do assistente é responder isso em uma frase, com o número vindo do banco e o link da tela.

Não é um ChatGPT interno e não é RAG. É uma camada de leitura com ferramentas sobre as leituras que já existem.

## 2. Escopo

**Dentro (v1):**

- Página `/assistente` no menu Geral, para admin, financeiro e aprovador.
- Chat com streaming, markdown mínimo (negrito, lista, link interno), três sugestões iniciais e "Nova conversa".
- Sete ferramentas de leitura, cada uma com a permissão da tela correspondente.
- Rodapé "Consultou: …" com as telas lidas.
- Auditoria da pergunta, das ferramentas e dos tokens; limite de 30 perguntas/hora.
- Testes de domínio (porteiro de permissão, parser de texto) e `npm run check` verde.

**Fora (v1):**

- Qualquer escrita (pagar, aprovar, resolver pendência, enviar ao Omie).
- Histórico entre recarregamentos ou entre dispositivos.
- RAG sobre `docs/`, `fontes/` ou contratos.
- Widget flutuante e atalho ⌘K (a busca rápida existente continua sendo navegação).
- Upload de arquivo, imagem ou áudio.
- Voz.

## 3. Decisões

| # | Decisão | Motivo |
|---|---|---|
| D-1 | Ferramentas, não RAG | os dados são estruturados; RAG erraria soma e não daria link de tela |
| D-2 | Somente leitura | ação financeira exige pessoa; reduz superfície e LGPD |
| D-3 | Rota `/assistente` + item no menu | testável, evolutiva; ⌘K depois |
| D-4 | Sem persistência de conversa | menos dado guardado; 20 mensagens de contexto bastam |
| D-5 | Modelo de pesos abertos pelo AI Gateway da Vercel (era Anthropic até 23/12/2026; ver ADR-0007) | modelo aberto a pedido do usuário; troca de modelo em 1 variável |
| D-6 | Streaming + markdown mínimo + sugestões | percepção de qualidade sem dependência nova |
| D-7 | ADR de LGPD antes do código | regra do repositório e da issue 22 |
| D-8 | Linha a linha de contas/pendências; nunca paciente | utilidade real sem furar a ADR-0005 |
| D-9 | Ação nova `usar_assistente` | restrito não entra em tela que não responde nada |
| D-10 | Especialista restrito ao Hub | evita virar ChatGPT interno e limita custo/risco |
| D-11 | Sete ferramentas | cobre "o que fazer" e "por que o dado está velho" |
| D-12 | Markdown sem biblioteca; rodapé "Consultou" | menos dependência e mais confiança |
| D-13 | 30 msg/h contadas na auditoria; sem gravar resposta | sem infra nova e sem duplicar dado financeiro |
| D-14 | Testes de domínio + provedor mockado | mesmo rigor das outras telas |
| D-15 | Fechar a 22 e abrir a 43 | a 22 é decisão; a 43 é implementação |

## 4. Arquitetura

```text
 navegador (client component)
   useChat → POST /api/assistente { messages: UIMessage[] }
                    │
                    ├─ carregarSessao() + decidirAcesso("usar_assistente")
                    ├─ podePerguntarAgora()        → count na auditoria
                    ├─ registrarAuditoria(pergunta)
                    ├─ ferramentasDoAssistente(perfis) → tools filtradas
                    ├─ streamText(model, instructions, tools, stopWhen 6)
                    │     └─ execute → leituras de painel/dados.ts e pendencias
                    ├─ totalUsage → registrarAuditoria(resposta/tokens)
                    └─ createUIMessageStreamResponse
```

| Arquivo | Papel |
|---|---|
| `src/dominio/assistente.ts` | puro: lista de ferramentas, permissão de cada uma, limite |
| `src/dominio/texto-do-assistente.ts` | puro: parser de markdown e de link interno |
| `src/assistente/prompt.ts` | texto do sistema (persona, regras, vocabulário) |
| `src/assistente/modelo.ts` | `server-only`: provedor e modelo |
| `src/assistente/limite.ts` | `server-only`: contagem de perguntas na auditoria |
| `src/assistente/ferramentas.ts` | `server-only`: as sete ferramentas |
| `src/app/api/assistente/route.ts` | `POST`, sessão, limite, stream e auditoria |
| `src/app/(hub)/assistente/page.tsx` | `exigirAcesso`, metadata, Suspense |
| `src/app/(hub)/assistente/assistente.tsx` | client: `useChat`, lista, sugestões, input |
| `src/app/(hub)/assistente/resposta.tsx` | render do markdown mínimo |

## 5. Ferramentas

| Ferramenta | Permissão | Lê | Devolve |
|---|---|---|---|
| `onde_ir` | `usar_assistente` | `menuPara(perfis)` | telas permitidas com rótulo, seção e href |
| `pendencias` | `ver_conferencia` | `contarPendenciasPorTipo` + tabela `pendencias` (20) | abertas, sem categoria, amostra (id, tipo, descrição, data) |
| `contas_em_aberto` | `ver_contas` | `lerContasEmAberto("todas", hoje, hoje+dias)` | total, quantidade e 30 linhas (fornecedor, valor, vencimento, vencida) |
| `repasses_do_mes` | `ver_repasse` | `lerRepasseDoMes` | mês, títulos, total |
| `receita_do_mes` | `ver_receita` | `lerReceitaDoMes` | bruto, glosa, líquido, procedimentos |
| `indicadores_do_mes` | `ver_contas` | `lerIndicadoresDoMes` | margem, EBITDA, ticket, PMR, glosa |
| `saude_das_sincronizacoes` | `ver_conferencia` | `lerSaudeDasSincronizacoes` | total e nomes parados |

Todas usam a aba **Todas** e dizem isso na resposta quando o número é dinheiro. `dias` é limitado a 1–90; `mes` inválido cai no mês corrente.

Erros de leitura viram `{ erro: "falha_na_leitura" }`, sem a mensagem técnica (que fica no log do servidor), para o modelo responder "não consegui consultar"; falta de permissão vira `{ erro: "sem_permissao" }`.

## 6. Fluxo de uma pergunta

1. A pessoa digita "o que tenho pra fazer hoje?".
2. O cliente chama a rota com as últimas 20 mensagens.
3. A rota valida sessão, perfil, config e limite; registra `assistente_pergunta`.
4. O modelo recebe só as ferramentas permitidas. Se precisar, chama `pendencias` e `contas_em_aberto({ dias: 7 })`.
5. As funções releem o banco (mesmas da tela) e devolvem JSON compacto.
6. O modelo escreve em até 6 linhas e termina com `Abrir: [Conferência](/conferencia)`.
7. Ao fim, `assistente_resposta` grava ferramentas e tokens (sem a resposta).
8. O rodapé do cartão mostra "Consultou: Conferência · Contas a pagar/receber".

## 7. Tela

```text
Assistente
{nome}, pergunte sobre contas, repasses, receita, pendências e telas.
Ele lê os dados da aba Todas; confira na tela antes de decidir.   [Nova conversa]

[ Por onde começar ]
[ O que eu preciso resolver hoje? ] [ Quais contas vencem esta semana? ] [ Como está a receita do mês? ]

                                        [ pergunta do usuário ]
[ resposta em cartão ................................ ]
[ Consultou: Conferência · Contas a pagar/receber ]

[ Pergunte ao assistente do Hub… ] [↑]
O assistente só lê os dados; pagar, aprovar e enviar ao Omie continuam sendo feitos por uma pessoa.
```

Estados: vazio (sugestões), `submitted` (spinner "Consultando o Hub…"), `streaming` (texto crescendo + botão parar), `error` (alerta com o motivo da rota, como limite por hora ou não configurado, ou a frase genérica + fechar), resposta sem texto e sem ferramenta (cartão vazio — bug, não mostrar "pensando" para sempre).

## 8. Segurança e LGPD

- Chave só no servidor; o cliente fala apenas com `/api/assistente`.
- `decidirAcesso` na rota e `exigirAcesso` na página; ferramentas filtradas por perfil e revalidadas no `execute`.
- Sem nome de paciente, CPF, payload bruto, `dados_brutos/` ou `.env` no contexto (ADR-0005).
- Link externo não vira clique; `javascript:` nunca vira `href`.
- Pergunta e metadados na auditoria; resposta não é gravada.
- Mensagem de erro genérica para o usuário; log do servidor sem a pergunta.
- A rota valida as mensagens (`safeValidateUIMessages`) e só repassa texto de usuário e assistente: mensagem de sistema ou resultado de ferramenta vindo do navegador é descartado.

## 9. Limites e custo

| Item | Valor |
|---|---|
| Perguntas por usuário/hora | 30 |
| Mensagens no contexto | 20 |
| Caracteres por mensagem | 2.000 |
| Passos de ferramenta | 6 |
| Tokens de saída | 4.000 (o raciocínio do Opus 5.5 conta no teto) |
| Esforço | `low` (`providerOptions.anthropic.effort`) |
| `maxDuration` da rota | 60 s |

Estimativa: uma pergunta com duas ferramentas fica na casa de 3–6 mil tokens de entrada e < 500 de saída; o Opus 5.5 é o modelo mais caro da família; se o custo pesar, `ASSISTENTE_MODELO=claude-sonnet-5-5` ou `claude-haiku-5-5` reduz bastante sem mudar código.

## 10. Testes

- `src/dominio/assistente.test.ts`: perfis recebem as ferramentas certas; restrito não recebe; nome fora da lista não vira ferramenta.
- `src/dominio/texto-do-assistente.test.ts`: negrito, lista, link interno, link externo e `javascript:` como texto.
- `src/dominio/menu.test.ts`: `/assistente` em Geral, ausente para restrito; trilha.
- `src/dominio/permissoes.test.ts`: `usar_assistente` para os três perfis.
- `npm run check` verde (typecheck + lint + unitários).

Fora dos testes automatizados (fase 2): teste de contrato da rota com provedor mockado e teste de integração contra o Supabase real, ambos no projeto `integracao`.

## 11. Critérios de aceite

- [x] `/assistente` abre para admin, financeiro e aprovador; restrito é redirecionado para `/sem-acesso`.
- [x] Menu e busca rápida mostram a tela só para quem pode.
- [ ] Resposta em streaming, com link interno clicável e rodapé de ferramentas (falta teste com a chave real).
- [ ] Número de contas/pendências igual ao da tela correspondente (falta teste com a chave real).
- [ ] Pergunta fora do escopo é recusada em uma frase (falta teste com a chave real).
- [x] Nenhuma ferramenta de escrita existe na rota.
- [x] Pergunta, ferramentas e tokens na auditoria; resposta não.
- [x] 31ª pergunta na mesma hora responde 429.
- [x] `npm run check` verde.

## 12. Ordem de implementação (para outra sessão)

1. Domínio: `assistente.ts` + `texto-do-assistente.ts` e testes.
2. Permissão `usar_assistente`, item de menu, ícone, testes de menu/permissão.
3. `assistente/prompt.ts`, `modelo.ts`, `limite.ts`.
4. `assistente/ferramentas.ts` reusando `painel/dados.ts` e a tabela `pendencias`.
5. Rota `POST /api/assistente` com auditoria e limite.
6. Página e componentes `assistente.tsx` / `resposta.tsx`.
7. `npm run check`; teste manual com as três sugestões.

## 13. Variáveis de ambiente

```env
# na Vercel, o OIDC do projeto basta; localmente:
AI_GATEWAY_API_KEY=

# opcional
ASSISTENTE_MODELO=deepseek/deepseek-v4.1-flash
```

Nada disso vai para o navegador nem para o git.

## 14. Riscos

| Risco | Mitigação |
|---|---|
| Modelo inventar número | prompt proíbe; ferramenta é a única fonte; teste manual com perguntas capciosas |
| Chat vazar dado por perfil | ferramenta filtrada por permissão + revalidação no `execute` |
| Custo imprevisível | limite por hora, 20 mensagens, 4.000 tokens de saída, esforço `low` |
| Provedor fora do ar | erro genérico na tela; nada é gravado como resposta |
| Número do chat divergir da tela | mesmas funções de leitura; a aba é sempre a mesma e está na resposta |
| Texto do modelo com HTML | parser só aceita negrito, lista e link interno |

## 15. Depois (não é esta issue)

- Fase 2 de escrita: resolver pendência com justificativa redigida e confirmação humana (reusa `resolverPendencia` e a auditoria do banco).
- Ações rápidas a partir da resposta ("abrir conferência filtrada").
- RAG sobre `docs/` e `fontes/` para perguntas conceituais, com índice e nova ADR.
- ⌘K abrindo o assistente com a pergunta já preenchida.
- Teste de contrato com provedor mockado e avaliação com perguntas reais.
