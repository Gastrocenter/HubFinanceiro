# 22 — LLM com RAG para explicar os dados: ADR de LGPD

**Fechada em 09/12/2026.** Decidida na [ADR-0007](../adr/0007-assistente-e-lgpd.md): ferramentas de leitura em vez de RAG, sem dado de paciente, somente leitura no v1. Implementação na [issue 43](./43-assistente-do-hub-chat.md).

**Tipo:** a definir · **Depende de:** nada · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## Ideia
Uma LLM que ajude a traduzir os dados do Hub ("por que o resultado de outubro caiu?", "quanto foi de imposto na Sabin?"), com RAG sobre os dados e os documentos do Hub.

## Ponto de partida recomendado
Antes de qualquer código, um **ADR sobre LGPD**. Pela ADR-0005, nenhum dado de paciente vai para o modelo. A LLM só veria totais, categorias e cadastros (profissionais, convênios), e nunca o payload bruto.

## Ainda falta decidir (rodada de perguntas futura)
- Quais perguntas a LLM deve responder primeiro, e para qual perfil.
- O que entra no índice do RAG (totais por mês? glossário e ADRs? planilhas da issue 21?).
- Provedor, onde os dados são processados e retenção (operador de dados sob a LGPD).
- Como mostrar a fonte de cada resposta, para o número poder ser conferido.

## Resolução (09/12/2026)

As quatro perguntas foram respondidas e viraram a [ADR-0007](../adr/0007-assistente-e-lgpd.md):

- **Perguntas e perfil:** "o que tenho para fazer hoje", "o que vence" e "como está o mês", para admin, financeiro e aprovador; o restrito não usa o assistente.
- **Índice:** nenhum no v1. Não é RAG: sete ferramentas leem as mesmas funções das telas. RAG sobre `docs/` e `fontes/` fica para uma issue futura, se aparecer demanda por texto.
- **Provedor e retenção:** modelo de pesos abertos pelo AI Gateway da Vercel, sem treino com os dados (era a Anthropic até 23/12/2026; ver ADR-0007). A resposta não é retida no Hub; a auditoria guarda pergunta, modelo, ferramentas e tokens.
- **Fonte de cada resposta:** cada consulta aparece num cartão com os números da própria tela (desde 23/12/2026; antes era o rodapé "Consultou: …"), e a resposta termina com o link interno da tela. Todo número vem de ferramenta, nunca do modelo.

O que a 22 pedia e a 43 entregou: leitura sem dado de paciente, sem payload bruto e sem escrita.
