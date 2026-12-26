# 56 — Conciliação bancária no Hub

Status: needs-info

**Tipo:** HITL no pré-requisito, depois AFK · **Depende de:** 24, 28 · **Origem:** conversa de 26/12/2026 ([ADR-0009](../adr/0009-conciliacao-bancaria-no-hub.md)), a partir da tela de conciliação do finora

## Contexto
A conciliação bancária passa a ser feita no Hub (ADR-0009). O Hub lê o extrato de cada conta corrente no Omie, sugere o par de cada linha entre as contas do Hub e, ao conciliar, marca a linha como conciliada no Omie.

## Pré-requisito (needs-info)
**O extrato ainda não entra no Omie.** Antes de construir, o financeiro precisa definir como ele entra:
- OFX baixado no banco e importado no Omie;
- ou integração bancária do próprio Omie.

Depois disso, conferir num caso real:
- se as linhas importadas e ainda sem par aparecem no `ListarExtrato`;
- como o código do movimento no extrato se relaciona com o código que `ConciliarLancCC` recebe.

## O que construir
- **Leitura:** extrato por conta corrente (`financas/extrato`, `ListarExtrato`), guardado bruto antes de normalizar, de forma idempotente. A conciliação já feita no Omie também é lida (data da conciliação).
- **Sugestão de par:** cada linha do extrato procura a conta do Hub com o mesmo valor e data próxima, e o fornecedor ou cliente parecido com o histórico do banco. A regra fica num módulo puro e testado.
- **Tela, no layout do finora:**
  - escolha da conta corrente;
  - quatro números no topo: saldo no extrato, saldo no sistema, diferença e percentual conciliado;
  - abas Pendentes, Conciliados e Ignorados;
  - cada pendente num cartão, com a sugestão de par ao lado e as ações Conciliar, Buscar conta e Ignorar;
  - "Aceitar sugestões" concilia de uma vez as linhas com sugestão segura.
- **Linha sem par:** fica pendente. O Hub não cria conta a partir do extrato.
- **Escrita no Omie:** conciliar chama `ConciliarLancCC` e desfazer chama `DesconciliarLancCC`. Tudo atrás da chave do envio, pela fila idempotente, com auditoria.
- **Menu:** "Conciliação" com o número de pendentes.

## Critérios de aceite
- [ ] Num mês real, a soma das linhas do extrato bate com o saldo do Omie de cada conta corrente.
- [ ] Conciliar no Hub marca a linha como conciliada no Omie, e desfazer desmarca. Repetir a chamada não duplica nada.
- [ ] Linha sem par fica pendente e não cria conta.
- [ ] A regra da sugestão tem testes com fixtures anonimizadas.
- [ ] O advisor de segurança do Supabase não aponta nada novo depois da migration.
