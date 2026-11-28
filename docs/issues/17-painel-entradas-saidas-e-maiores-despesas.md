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
- [ ] Somas em numeric exato no banco, com as mesmas regras de exclusão da issue 16 (um único lugar define as exclusões).
- [ ] O total das categorias do mês bate com o total pago do resultado realizado.
- [ ] O clique na categoria abre a tela de contas com o filtro já aplicado no endereço.
