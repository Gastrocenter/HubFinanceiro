# 32 — Fluxo de caixa (realizado e projetado)

Status: removida em 09/12/2026 — a tela foi retirada do Hub por decisão da gestão. As funções do banco (`fluxo_de_caixa`, `movimentos_do_periodo`, `movimentos_da_conta_corrente`) continuam, sem uso.

**Tipo:** AFK · **Depende de:** 16, 17 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O fluxo de caixa do finora (`js/pages/fluxo.js`) mostra dia a dia (ou mês a mês) o que entrou, o que saiu e o que ainda vai entrar e sair, com o saldo acumulado. O Hub já tem o realizado por mês (issue 17) e o previsto do mês (issue 16), mas não por dia nem com projeção para frente.

## O que construir
Uma tela **Fluxo de caixa** (`/fluxo`), com a permissão `ver_contas`:
- **Pílulas:** Diário (os dias do mês escolhido) e Mensal (12 meses até o escolhido, mais 3 à frente).
- **Realizado:** o recebido e o pago, pela data de efetivação.
- **Projetado:** as contas em aberto, pela data de vencimento, de hoje em diante. As vencidas em aberto entram num item separado, "vencido em aberto", e não no dia de hoje.
- **Exclusões:** as mesmas do resultado (`contas_do_resultado`). Investimento e retirada aparecem abaixo da linha.
- **Blocos:** entradas, saídas e resultado do período, com o realizado e o projetado separados.
- **Gráfico:** barras de entrada e saída, com a linha do acumulado. O projetado vem hachurado ou mais claro.
- **Tabela:** dia (ou mês), entradas, saídas, resultado e acumulado. Mais o "Exportar" em CSV.
- **Acumulado sem saldo:** o Hub não sabe o saldo do banco, então o acumulado começa em zero no início do período, e a tela diz isso. O saldo inicial entra quando o Omie ler as contas correntes (issues 24 e 40).
- **Leitura:** uma função nova no banco, com a soma por dia e por natureza, e a separação entre realizado, projetado e vencido. Ela deve conferir com `realizado_por_mes` mês a mês.

## Critérios de aceite
- [ ] No modo Mensal, o realizado de cada mês é igual ao de "Entradas × saídas" do painel, ao centavo.
- [ ] No modo Diário, a soma dos dias de um mês fechado é o realizado do mês.
- [ ] O projetado de um dia é igual à tela de contas em aberto com vencimento naquele dia.
- [ ] O teste em SQL cobre conta vencida, conta paga antes do vencimento e conta fora do resultado.
