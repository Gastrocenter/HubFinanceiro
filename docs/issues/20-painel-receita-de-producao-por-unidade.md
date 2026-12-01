# 20 — Painel: receita de produção por unidade

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 13, 15 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
A receita de produção por competência (bruto − glosa + recuperado) sai do destaque do painel. Ela mede produção, não dinheiro, e o destaque agora é o resultado (issue 16).

- O gráfico de receita (já em Recharts, issue 15) desce para a parte de baixo da primeira camada do painel.
- Ele respeita as abas: na aba Albert Sabin, mostra a produção dos convênios da Sabin (issue 13). Na aba Todas, pode empilhar por unidade, com "Sem unidade" visível.
- Ganha a variação contra o mês de comparação.

## Critérios de aceite
- [x] Stella Central + Albert Sabin + sem unidade = Todas, em todos os meses do gráfico.
- [x] Clicar num mês abre a Receita no mesmo mês e na mesma aba.

## Comentários

### Implementação (01/12/2026)

- **Fora do destaque:** o tile "Receita líquida" saiu da fila de indicadores do topo. O número do mês escolhido e a variação contra o mês de comparação foram para o cartão do gráfico, "Receita de produção por mês", que fecha a primeira camada.
- **Abas:** o gráfico lê o `resumo_receita` na aba da seleção, o mesmo da tela Receita, sem migration nova.
  - Na aba Todas, cada barra empilha Stella Central, Albert Sabin e Sem unidade, com legenda e colunas por unidade na tabela.
  - Numa unidade, a barra mostra só a produção dela.
  - `totaisDaReceita` (`src/receita/totais-da-receita.ts`) só lê as linhas que o banco somou.
- **Clique:** cada mês abre `/receita` com a seleção do endereço trocando só o mês, então a aba e a comparação seguem iguais.
- **Perfil com `ver_receita` e sem `ver_contas`:** não vê o resultado em cima, então ganha o seletor de mês e de aba logo acima do gráfico.

**Conferido em SQL.** Nos 6 meses do gráfico (jul a dez/2026), a soma das unidades é igual a Todas ao centavo, e a aba Stella e a aba Sabin batem com a parte delas em Todas. O teste `supabase/tests/unidade_do_convenio.sql` ganhou essas duas verificações (`TESTE_OK`).

**Em aberto.**
- Não verificado no celular (o Hub exige login).
- Os 6 meses são os últimos com receita em qualquer unidade. Numa aba, um mês sem produção dela aparece zerado.
- Uma unidade com líquido negativo desenha zero na pilha, então a pilha pode passar do total escrito. O texto é sempre o exato.
