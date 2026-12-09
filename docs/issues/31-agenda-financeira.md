# 31 — Agenda financeira

Status: removida em 09/12/2026 — a tela foi retirada do Hub por decisão da gestão. As funções do banco (`fluxo_de_caixa`, `movimentos_do_periodo`, `movimentos_da_conta_corrente`) continuam, sem uso.

**Tipo:** AFK + verificação manual no app · **Depende de:** 08b, 12 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O finora tem uma agenda de vencimentos (`js/pages/agenda.js`): a semana em sete colunas ou o mês em calendário, com as contas a pagar e a receber de cada dia. No Hub, hoje, só dá para ver o vencimento numa tabela filtrada.

## O que construir
Uma tela **Agenda** (`/agenda`), com a permissão `ver_contas`:
- **Semana** (padrão): sete colunas, de segunda a domingo.
  - O topo de cada dia mostra o dia e o saldo do dia (a receber menos a pagar).
  - Cada conta é um cartão com o tipo (entrada ou saída), a descrição ou o fornecedor, o valor e a situação. O cartão fica amarelo se está vencido e apagado se já foi pago.
  - O dia de hoje fica em destaque, e o fim de semana em outra cor.
  - Abaixo de 820px, as colunas rolam na horizontal.
- **Mês:** calendário de 7 colunas.
  - Cada dia mostra o total a receber (azul) e a pagar (rosa), e uma marca de "atraso" se tem conta vencida.
  - Clicar num dia abre a semana dele.
- **Controles:** anterior, próximo e "Hoje"; as pílulas Tudo, A pagar e A receber; Semana e Mês; e a aba de unidade.
- **Clique numa conta:** abre a tela de contas naquele dia e fornecedor, com o mesmo link de "Próximos vencimentos" do painel (`proximosVencimentos` em `src/painel/dashboard.ts`).
- **Leitura:** a mesma `listar_contas`, pela data de vencimento, uma consulta para o período inteiro da semana ou do calendário.

## Fora
- Criar lançamento a partir de um dia, como faz o finora: o Hub não lança no ProDoctor (depois, pelo Omie).

## Critérios de aceite
- [ ] O total de cada dia é o mesmo da tela de contas filtrada naquele dia de vencimento.
- [ ] A semana atravessa a virada do mês e do ano sem perder conta (teste da regra das datas).
- [ ] Uma conta paga no dia do vencimento aparece como paga, e uma em aberto de ontem como vencida (fuso de São Paulo).
- [ ] O item entrou no menu e na busca rápida, e foi conferido no celular.
