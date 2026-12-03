# 34 — Relatórios: atraso por idade e maiores clientes e fornecedores

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 08b, 12 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
A tela de relatórios do finora (`js/pages/relatorios.js`) responde perguntas que a clínica faz todo mês: quanto está atrasado e há quanto tempo, e quem são os maiores clientes e fornecedores.

## O que construir
Uma tela **Relatórios** (`/relatorios`), com a permissão `ver_contas`, no mês e na aba escolhidos:
- **Atraso por idade**, para pagar e para receber: as contas vencidas em aberto, nas faixas 1–30, 31–60, 61–90 e mais de 90 dias, cada faixa com o valor e o número de contas. Em barras, como o finora, e com uma tabela ao lado. A idade é contada a partir de hoje, no fuso de São Paulo.
- **Maiores clientes** (convênios) e **maiores fornecedores** do mês: os 10 maiores por valor efetivado, com o número de contas e a participação no total. Paciente fica de fora (ADR-0005).
- **Exportar lançamentos:** o CSV das contas do mês, como na issue 30.
- **Links:** cada faixa e cada nome abre a tela de contas filtrada.

## Fora
- **Orçado × realizado:** vai para a issue 41, porque precisa de metas que ainda não existem.
- **Despesas por centro de custo:** o ProDoctor não manda centro de custo. Se a gestão quiser, ele vem do departamento do Omie (issue 25).

## Critérios de aceite
- [ ] A soma das faixas de atraso é igual ao "vencido em aberto" do painel da mesma aba.
- [ ] O total dos maiores clientes e fornecedores confere com a tela de contas filtrada pelo nome.
- [ ] Nenhuma linha traz paciente (teste em SQL com conta de tipo Paciente).
