# 19 — Painel: quadro de ações

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 12 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
A segunda camada do painel, **"o que fazer hoje"**, como um quadro no estilo Trello com as colunas **Vencido → Vence hoje → Esta semana → Em dia**.

- Os cartões **se movem sozinhos** conforme a data e a situação. Não há arrastar, porque o Hub não altera dado do ProDoctor.
- Cada cartão **agrupa uma ação**, por exemplo "3 contas a pagar vencidas · R$ 4.210 · Pessoal, Administrativo". Tipos de cartão:
  - contas a pagar e a receber (vencidas, vencendo hoje, nesta semana);
  - repasse a pagar do mês;
  - pendências abertas;
  - itens sem categoria;
  - sincronizações paradas.
- Uma conta **acima de R$ 5.000** ganha cartão próprio. O valor começa como constante no código e, se precisar ser editável, vai para Cadastros numa issue futura.
- Um tipo de ação sem nada a fazer aparece como "em dia" na coluna Em dia, e não some.
- Clicar num cartão abre a tela já filtrada (contas por situação e período, conferência, categorias).
- No celular, o quadro vira uma lista ordenada por coluna.
- Cada cartão só aparece para quem pode abrir a tela dele.
- "Hoje" e "esta semana" no fuso de São Paulo.

## Critérios de aceite
- [ ] Função pura que distribui as ações nas colunas, testada com datas de borda (vence hoje, ontem, domingo, virada de mês).
- [ ] O total de um cartão de contas bate com o total da tela de contas aberta pelo clique.
- [ ] O cartão próprio aparece para uma conta acima do corte e não aparece também dentro do cartão agrupado.
- [ ] Verificado no celular (largura de 375 px).
