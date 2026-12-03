# 38 — Produção (receita) no layout do finora

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 06, 13 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
A tela de produção do finora (`js/pages/producao.js`) mostra procedimentos, produzido, glosado e repasse em quatro blocos. Depois vem a lista de procedimentos, com filtro de glosa. A tela de receita do Hub tem os mesmos números em tabela, por convênio e profissional.

## O que construir
Na tela `/receita`, no mês e na aba:
- **Blocos:** procedimentos, produzido (bruto), glosado (com a taxa) e repasse do mês, com a variação contra o mês de comparação.
- **Pílulas:** Todos, Com glosa e Recuperados, para filtrar a lista.
- **Lista de procedimentos:** data, procedimento, profissional, convênio, valor, glosa e recuperado. É paginada e exporta em CSV, sem paciente.
- **Resumos de hoje** (por convênio e por profissional) mantidos, nas cores novas.

## Fora
- **Lançar procedimento, importar CSV e registrar glosa,** como no finora: a produção vem do ProDoctor.

## Critérios de aceite
- [ ] Os blocos são iguais aos totais do `resumo_receita` na mesma aba.
- [ ] A lista com o filtro "Com glosa" soma a glosa do mês.
- [ ] Nenhuma coluna traz paciente.
