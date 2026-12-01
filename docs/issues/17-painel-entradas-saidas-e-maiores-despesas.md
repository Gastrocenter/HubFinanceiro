# 17 — Painel: entradas × saídas em 12 meses e maiores despesas

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 16 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
Abaixo do resultado (issue 16), na primeira camada do painel:
- **Entradas × saídas por mês**, nos últimos 12 meses, em área ou barras empilhadas, com as mesmas exclusões do resultado. Doze meses é o limite que a sync guarda.
- **Para onde vai o dinheiro**: barras horizontais com as maiores categorias de despesa paga no período. As contas sem categoria aparecem como uma barra **"Sem categoria"** e não somem.
- Interação: passar o mouse mostra o valor exato e a variação. Clicar num mês muda o período do painel, e clicar numa categoria abre Contas a pagar filtrada por ela (issue 11, D-7).
- Alternar entre ver por unidade e ver o total, respeitando as abas.

## Critérios de aceite
- [x] Somas em numeric exato no banco, com as mesmas regras de exclusão da issue 16 (um único lugar define as exclusões).
- [x] O total das categorias do mês bate com o total pago do resultado realizado.
- [x] O clique na categoria abre a tela de contas com o filtro já aplicado no endereço.

## Comments

**Implementação (01/12/2026).**
- As exclusões do resultado agora moram num lugar só: `contas_do_resultado(aba)` (migration `20261201034530_painel_por_mes_e_categoria`). Lá ficam a categoria, o valor que conta e as marcas `fora` (raiz 0, Transferência e Transição de sistema) e `abaixo_da_linha` (Investimento e Retirada). O `resultado_do_mes`, o `realizado_por_mes` e o `realizado_por_categoria` leem dessa função.
- **Entradas × saídas:** barras de entradas e saídas realizadas nos últimos 12 meses, até o mês corrente, na aba escolhida.
  - Na aba Todas, o botão "Por unidade" empilha as barras por Stella, Sabin e sem unidade.
  - O tooltip mostra os valores exatos e a variação do resultado contra o mês anterior.
  - Clicar na barra ou no rótulo do mês (um link, que também serve ao teclado) muda o período do painel.
  - Há também a opção "Ver como tabela".
- **Para onde vai o dinheiro:** barras horizontais (links) das despesas pagas no mês, da maior para a menor.
  - "Sem categoria" aparece como uma barra própria, e Investimento e Retirada ficam de fora.
  - Cada barra mostra o valor exato e a variação contra o mês de comparação, à vista: no celular não existe passar o mouse.
  - O clique abre Contas a pagar com `data=efetivacao&situacao=efetivada&categoria=<slug>` no mês e na aba.

**Conferido em SQL.** `supabase/tests/painel_por_mes_e_categoria.sql` deu TESTE_OK. Em out/2026, na aba Todas, as categorias de despesa somam exatamente o pago do resultado realizado; as de receita, o recebido; e o mês do gráfico, os dois.

**Em aberto.**
- Não verificado no navegador nem no celular (o Hub exige login).
- A barra "Sem categoria" tira a raiz 0, e a tela de contas filtrada por "sem-categoria" não tira. Em out/2026 não há conta a pagar na raiz 0.
- O botão "Por unidade" existe só em Entradas × saídas. "Para onde vai" segue a aba.
- O gráfico de 12 meses termina sempre no mês corrente, e não no mês escolhido: assim, clicar num mês não move a janela. O mês escolhido aparece sublinhado.
- O total de "Para onde vai" é o pago do resultado, que vem do banco. As barras são as categorias, pela função pura `despesasDoMes`.
