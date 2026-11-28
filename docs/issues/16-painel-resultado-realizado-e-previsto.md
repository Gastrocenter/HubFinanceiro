# 16 — Painel: resultado realizado e previsto

Status: ready-for-agent

**Tipo:** AFK + verificação manual · **Depende de:** 12, 15 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## Contexto
O painel passa a ter duas camadas, sujeitas às permissões de cada perfil: **"como estamos"** em cima e **"o que fazer hoje"** embaixo (issue 19). Um painel só atende o financeiro e os sócios. Esta issue cria o topo da primeira camada.

## O que construir
No destaque do painel, para o período e a aba escolhidos:
- **Resultado realizado**: contas a receber recebidas − contas a pagar pagas no mês.
- **Resultado previsto**: o realizado mais o que ainda vence até o fim do mês e está em aberto.
- **Vencido em aberto**: não entra no previsto e aparece à parte, como risco do mês.
- Cada número com a variação contra o mês de comparação (issue 15).

Regras do resultado (decisões de 28/11/2026):
- Fica de fora: a categoria **Transferência**, a **raiz 0** (abertura e fechamento de caixa) e "**Receitas Transição de Sistema**".
- **Investimento** e **Retirada** ficam abaixo da linha: o destaque é o resultado operacional, e a cascata (issue 18) mostra o resto.
- A receita de produção por competência sai do destaque (issue 20).

Funciona no celular: em tela pequena os números ficam empilhados e legíveis.

## Critérios de aceite
- [ ] Soma em numeric exato numa função do banco, por aba e período, com as exclusões acima.
- [ ] Teste SQL: o realizado de out/2026 na aba Todas bate com a soma conferida à mão em SQL.
- [ ] Teste puro das regras de exclusão e de vencido × previsto.
- [ ] Perfil sem `ver_contas` não vê esses números.
- [ ] Verificado no celular (largura de 375 px).
