---
status: accepted
---
# Assistente de leitura com ferramentas e LGPD

O Hub ganha um assistente de leitura: uma página de chat que responde sobre contas, receita, repasses, pendências e telas usando **ferramentas** que releem as mesmas funções das telas. Não é RAG, não envia dado de paciente ao provedor e não escreve no banco. A resposta completa não é gravada; a pergunta, as ferramentas usadas e o custo em tokens entram na auditoria.

## Context

A issue 22 pedia uma decisão de LGPD antes de qualquer código de LLM. O caso de uso real, conversado em dezembro de 2026, não é "explicar documentos": é responder "o que eu tenho para fazer hoje?" e "onde eu resolvo isso?". Isso é leitura de dados estruturados, não recuperação semântica sobre texto.

O projeto já tem as regras que faltavam:

- ADR-0002: o navegador nunca acessa o banco; tudo passa pelo servidor.
- ADR-0005: o modelo não tem coluna de paciente; payload bruto não é dado de produto.
- `src/dominio/permissoes.ts`: cada tela exige uma ação, e o perfil restrito não vê dados financeiros.
- `src/lib/auditoria.ts` + tabela `auditoria`: log append-only, sem policy de RLS.

## Decision

1. **Ferramentas, não RAG.** Sete leituras viram ferramentas (`src/assistente/ferramentas.ts`): telas, pendências, contas em aberto, repasse do mês, receita do mês, indicadores e saúde das sincronizações. Cada uma chama a função que a tela correspondente chama, para o número do chat bater com a tela.
2. **Duas camadas de permissão.** A página exige `usar_assistente` (nova ação, concedida a admin, financeiro e aprovador). Cada ferramenta exige a permissão da tela que lê, e o modelo só recebe as ferramentas permitidas ao perfil. O `execute` confere de novo.
3. **Só leitura no v1.** O assistente não paga, não aprova, não resolve pendência e não envia ao Omie. Ele aponta a tela e diz que a ação é humana.
4. **Dados expostos ao provedor.** Linha a linha de **contas** (fornecedor, valor, vencimento, categoria) e de **pendências** (tipo, descrição, data), agregados de receita/repasse/indicadores e a lista de telas. **Nunca**: nome de paciente, CPF, payload bruto do ProDoctor, conteúdo de `dados_brutos/`, chave, token ou `.env`.
5. **Provedor.** Modelo de pesos abertos pelo AI Gateway da Vercel (decidido com o usuário em 23/12/2026, no lugar da Anthropic). O padrão é `deepseek/deepseek-v4.1-flash`, com `alibaba/qwen4-35b-a3b` de reserva se o principal falhar (`src/assistente/modelo.ts`); `ASSISTENTE_MODELO` troca o modelo sem mexer no código. Na Vercel o Gateway autentica pelo OIDC do projeto; fora dela, pela `AI_GATEWAY_API_KEY`. Nenhuma credencial vai ao navegador. A escolha final do modelo sai de um teste com as perguntas reais (chamar a ferramenta certa, não inventar número, responder em português).
6. **Operador e transferência.** Os dados da clínica passam pela Vercel (AI Gateway) e pelo provedor de inferência que ela escolher para o modelo, em geral fora do Brasil. Toda chamada vai com `disallowPromptTraining`: o Gateway só roteia para provedores com acordo de não treinar com o conteúdo. Há transferência internacional de dados financeiros da empresa — não de titular paciente. Retenção zero (`zeroDataRetention`) exige plano Pro ou Enterprise por requisição; avaliar antes de produção em escala, junto com o DPA da Vercel e o registro de operações da clínica.
7. **Retenção no Hub.** A resposta do modelo não é gravada. A auditoria guarda a pergunta, os nomes das ferramentas e os tokens de entrada/saída. A pergunta pode conter dado financeiro; a tabela já é append-only e restrita ao servidor.
8. **Limite e abuso.** 30 perguntas por usuário por hora, contadas na própria auditoria. Sem infraestrutura nova.
9. **Contexto.** Máximo de 20 mensagens por requisição e 2.000 caracteres por texto. Nada de histórico persistido: recarregou, a conversa some.
10. **Base legal.** O tratamento se apoia na execução do contrato de trabalho/prestação e no legítimo interesse da clínica na gestão financeira, com acesso restrito por perfil. Esta ADR registra a decisão técnica; a validação jurídica formal é da clínica.

## Consequences

- O número do chat é o mesmo da tela, porque a leitura é a mesma. Divergência vira bug de ferramenta, não "alucinação".
- O que não está em ferramenta não é respondido com número: o prompt proíbe inventar e o modelo não tem outra fonte.
- Sem RAG, o assistente não responde sobre documentos, contratos ou transcrições. Se isso for necessário, é uma issue separada, com índice próprio e nova decisão de LGPD.
- Fora da Vercel, a página não funciona sem a `AI_GATEWAY_API_KEY`: a rota responde 503 e a tela mostra o motivo.
- Modelos abertos variam em chamar ferramentas e seguir regras; trocar de modelo pede rodar de novo o teste das perguntas reais.
- O limite por auditoria conta apenas perguntas registradas; uma falha do provedor antes do registro não consome cota.

## Considered Options

- **RAG sobre os dados e documentos.** Descartado no v1: os números vêm de tabelas, não de texto; recuperação semântica erraria somas e não diria "onde clicar". Fica para perguntas sobre `docs/` e `fontes/`, se aparecer demanda.
- **LLM com acesso direto ao banco.** Descartado: quebra a ADR-0002 e tira o controle de permissão do código.
- **Histórico em tabela.** Descartado no v1: cria superfície de dados sem retorno; 20 mensagens de contexto bastam para o uso real.
- **Modelo local (Ollama/vLLM) num servidor da clínica.** Os dados não sairiam da clínica, mas exige servidor com GPU acessível pela Vercel, e modelos menores chamam ferramentas pior. Descartado em 23/12/2026; pode voltar se a LGPD pedir.
- **Anthropic (Claude) direto.** Era o padrão até 23/12/2026; trocado por modelos abertos a pedido do usuário.
