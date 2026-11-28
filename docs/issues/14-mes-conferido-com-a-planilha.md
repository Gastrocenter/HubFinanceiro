# 14 — Mês conferido com a planilha

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 12 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## Problema
A validação contra as planilhas (issue 09) ainda não foi feita. Os números do Hub aparecem sem dizer se já foram conferidos, o que passa uma confiança que eles ainda não têm.

## O que construir
- Na tela de Conferência, admin ou financeiro marca e desmarca um mês como **conferido com a planilha**. Cada marcação grava na auditoria (quem marcou e quando).
- Ao lado do controle de período (issue 12), toda tela mostra o selo discreto **"não conferido com a planilha"** quando o mês do período ainda não foi conferido.
- Depois da issue 21, a importação da planilha passa a marcar o mês sozinha. A marcação à mão continua existindo.

## Critérios de aceite
- [ ] Tabela nova com RLS ligado e sem policy, e o advisor de segurança rodado.
- [ ] Marcar e desmarcar exigem permissão de admin ou financeiro e gravam na auditoria.
- [ ] O selo aparece em Painel, Receita, Repasses e Contas para mês não conferido, e some quando o mês é conferido.
