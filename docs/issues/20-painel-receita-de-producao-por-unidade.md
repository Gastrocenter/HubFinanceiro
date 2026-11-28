# 20 — Painel: receita de produção por unidade

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 13, 15 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
A receita de produção por competência (bruto − glosa + recuperado) sai do destaque do painel. Ela mede produção, não dinheiro, e o destaque agora é o resultado (issue 16).

- O gráfico de receita (já em Recharts, issue 15) desce para a parte de baixo da primeira camada do painel.
- Ele respeita as abas: na aba Albert Sabin, mostra a produção dos convênios da Sabin (issue 13). Na aba Todas, pode empilhar por unidade, com "Sem unidade" visível.
- Ganha a variação contra o mês de comparação.

## Critérios de aceite
- [ ] Stella Central + Albert Sabin + sem unidade = Todas, em todos os meses do gráfico.
- [ ] Clicar num mês abre a Receita no mesmo mês e na mesma aba.
