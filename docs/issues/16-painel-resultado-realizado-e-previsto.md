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
- [x] Soma em numeric exato numa função do banco, por aba e período, com as exclusões acima.
- [x] Teste SQL: o realizado de out/2026 na aba Todas bate com a soma conferida à mão em SQL.
- [x] Teste puro das regras de exclusão e de vencido × previsto.
- [x] Perfil sem `ver_contas` não vê esses números.
- [ ] Verificado no celular (largura de 375 px).

## Comments

**Implementação (01/12/2026).**
- Função `resultado_do_mes(mês, aba, hoje)` (migration `20261201031724_resultado_do_mes`). Ela soma exato no banco e devolve uma linha por (natureza, classe, motivo):
  - **realizado:** pago ou recebido, pela data de efetivação no mês, com o valor efetivado;
  - **a vencer:** em aberto, com vencimento no mês, de hoje em diante, com o valor da conta;
  - **vencido:** em aberto, com vencimento no mês, antes de hoje.
- `motivo` marca o que fica fora do destaque: a raiz 0 ("Abertura e fechamento de caixa"), Transferência e Transição de sistema. Investimento e Retirada também ficam de fora, mas marcados como "abaixo da linha". A categoria vem da mesma ligação das páginas de contas. Por isso, uma transferência a receber num item de despesa também fica de fora. A aba vem da raiz do código do plano, como nas contas.
- `montarResultado` (`src/contas/resultado.ts`), função pura e testada:
  - realizado = recebido − pago;
  - previsto = realizado + a receber − a pagar até o fim do mês;
  - o vencido fica à parte e não entra no previsto.
- Painel: a seção "Resultado de <mês>" tem o controle de período e as abas da issue 12 e três cartões: realizado, previsto e vencido em aberto (a receber e a pagar).
  - Cada número traz a variação contra o mesmo número do mês de comparação. Mês comparado sem contas mostra "—", e o mês em andamento vem marcado como "parcial".
  - O vencido leva à página de contas, filtrada por vencidas no mês e na aba.
  - "Fora do resultado" mostra, recolhido, o que ficou de fora.
  - Em tela pequena, os cartões ficam empilhados.
  - Só aparece para quem tem `ver_contas`.
- Os tiles de receita e de repasse e o gráfico continuam como na issue 15: último mês com dado, aba Todas.

**Conferido em SQL.** `supabase/tests/resultado_do_mes.sql` deu TESTE_OK. Ele cobre as classes, o "vence hoje" como a vencer, as exclusões com motivo, as abas e a aba inválida. O realizado de out/2026 na aba Todas é **R$ 54.746,36** (R$ 782.841,81 recebido − R$ 728.095,45 pago), igual à soma feita à mão na tabela com as mesmas exclusões. Ficaram fora, entre outros, R$ 220.300 de transferência (dos dois lados), R$ 101.190,50 de Transição de sistema e R$ 1.671,25 de Investimento.

**Revisão (01/12/2026).** Migration `20261201032705_resultado_do_mes_revisao`.
- Vencido em aberto, como no glossário: conta em aberto com vencimento antes de hoje e até o fim do mês escolhido. Inclui o que venceu em meses anteriores e continua em aberto. Visto de 01/12, o vencido de novembro é R$ 271.490,53 a receber e R$ 280.625,52 a pagar, sem Transferência, Transição de sistema e caixa.
- "Abaixo da linha" (Investimento e Retirada) é decidido no banco, numa coluna da função, e não mais por nome no TypeScript.
- No cartão, a cor da variação segue o que ela significa: no vencido, subir é piorar. Mês futuro marca "projeção"; o corrente, "parcial".
- O "hoje" vai do servidor para a função, e não sai do relógio do banco.
- Os links do vencido para as páginas de contas saíram: elas filtram pelo mês e não tiram as exclusões, e o total não bateria com o do cartão.
- A combinação dos totais em TypeScript (`montarResultado`) entrou como exceção em CODING_STANDARDS. O banco soma cada linha; o TypeScript só junta esses totais, exato, porque esta issue pede o teste puro das regras de vencido × previsto.

**Em aberto.**
- Não verificado no celular nem no navegador (o Hub exige login): a largura de 375 px e os dois temas.
- A variação compara bases diferentes num mês passado: lá, o que estava em aberto já virou vencido ou realizado, e o vencido é medido hoje, e não no fim daquele mês.
- Conta em aberto com pagamento parcial entra no previsto e no vencido pelo valor inteiro, como nos cartões "em aberto" das páginas de contas.
- A ligação de categoria e a regra de valor repetem as de `contas_filtradas`. Se uma mudar, a outra também precisa mudar.
- Os tiles de receita e de repasse não seguem a aba: são o último mês com dado, na aba Todas (issue 15).
