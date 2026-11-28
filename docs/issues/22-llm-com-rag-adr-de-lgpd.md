# 22 — LLM com RAG para explicar os dados: ADR de LGPD

Status: needs-triage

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
