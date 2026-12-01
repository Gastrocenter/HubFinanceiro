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
- [x] Função pura que distribui as ações nas colunas, testada com datas de borda (vence hoje, ontem, domingo, virada de mês).
- [ ] O total de um cartão de contas bate com o total da tela de contas aberta pelo clique.
- [x] O cartão próprio aparece para uma conta acima do corte e não aparece também dentro do cartão agrupado.
- [ ] Verificado no celular (largura de 375 px).

## Comments

**Implementação (01/12/2026).**
- `distribuirAcoes` (`src/painel/acoes.ts`, pura e testada) distribui os cartões nas colunas Vencido → Vence hoje → Esta semana (até domingo) → Em dia, a partir do "hoje" em São Paulo. Os testes cobrem ontem, hoje, domingo, a virada do mês e a do ano.
- **Contas:** vêm da mesma `listar_contas` das páginas de contas (em aberto, vencimento até domingo, na aba do painel).
  - Há um cartão por natureza, coluna e mês do vencimento, porque a tela de contas trabalha dentro de um mês (issue 12). O clique abre a tela com o filtro que somou o cartão.
  - O cartão de vencidas leva `situacao=vencida` no mês. O de hoje e o desta semana levam `de/ate` e `situacao=aberta`.
  - Conta acima de R$ 5.000 (`CORTE_DO_CARTAO_PROPRIO`) ganha cartão próprio, com fornecedor e dia, e sai do agrupado. O agrupado avisa quantas foram para cartão próprio.
- **Outros cartões:**
  - repasse do mês corrente (Esta semana);
  - pendências abertas (Vence hoje, para a conferência);
  - itens sem categoria (Vence hoje, para Cadastros → Categorias);
  - sincronizações paradas (Vencido).
- Tipo sem nada a fazer aparece em "Em dia". Cada tipo só aparece para quem abre a tela dele: contas com `ver_contas`, repasse com `ver_repasse`, conferência com `ver_conferencia` e categorias com `revisar_cadastros`.
- Em tela larga, são quatro colunas; no celular, uma lista na ordem das colunas.

**Conferido em SQL.** As contas a pagar vencidas em nov/2026, na aba Todas, vistas de 01/12, somam R$ 246.016,17, o mesmo total da tela `/contas/pagar?aba=todas&situacao=vencida` (`totais_contas_filtradas`). Esse total inclui as 9 contas acima do corte, que estão em cartão próprio.

**Em aberto.**
- Não verificado no celular (o Hub exige login).
- O total do cartão agrupado não conta as contas que foram para cartão próprio, mas a tela aberta pelo clique mostra todas. O cartão avisa isso.
- Só os cartões de contas mudam de coluna pela data. Os outros têm coluna fixa:
  - sincronização parada: Vencido;
  - pendências e itens sem categoria: Vence hoje;
  - repasse do mês: Esta semana.
- O cartão de repasse mostra o total do mês na aba, e não se já foi pago: o Hub não sabe disso.
- O cartão de pendências conta todas as abertas, como a lista da conferência. As de item sem categoria têm também o cartão próprio.
- O link do cartão próprio filtra pelo dia e pelo fornecedor. Como a busca de fornecedor é por trecho do nome, a tela pode trazer outras contas do mesmo dia e fornecedor parecido.
- **Decisão do usuário (critério do total):** o cartão agrupado não soma as contas que foram para cartão próprio, então o total dele fica menor que o da tela. As saídas possíveis são: manter assim (o cartão avisa), não tirar a conta grande do agrupado, ou criar na tela de contas um filtro "até R$ X".
