# 30 — Contas a pagar e a receber no layout do finora

Status: ready-for-human

**Tipo:** AFK + verificação manual no app · **Depende de:** 11, 12 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
A tela de contas do finora (`js/pages/lancamentos.js`) mostra o mês de um jeito que se lê de relance: uma rosca do mês, três blocos coloridos, as contas que esperam pagamento e as últimas baixas, e só depois a tabela. A tela do Hub tem os mesmos dados e os filtros da issue 11, mas começa direto pela tabela.

## O que construir
Nas duas telas (`/contas/pagar` e `/contas/receber`), no mês e na aba escolhidos:
- **Coluna da esquerda** (300px; empilha abaixo de 1200px):
  - **rosca** do total do mês por vencimento: pago (ou recebido), a vencer e vencido, com o total no centro;
  - **três blocos:** pago ou recebido no mês (com a variação), a vencer no mês e vencido de qualquer mês (com o número de contas).
- **Coluna da direita:**
  - **"Aguardando pagamento"** (ou "Aguardando recebimento"): as 4 contas em aberto mais próximas do vencimento, em cartões que rolam na horizontal, com fornecedor, valor, descrição e a data em etiqueta colorida pela situação;
  - **"Últimas baixas":** as 6 contas efetivadas mais recentes, com o valor em destaque (oliva para entrada, rosa para saída);
  - **pílulas de situação** (Todos, A vencer, Vencidos, Pagos ou Recebidos), que ligam os filtros que já existem;
  - a **tabela e os filtros de hoje**, sem mudança de regra.
- **"Exportar"** baixa o CSV da tabela filtrada, no mesmo formato das planilhas do Omie (`montarCsv`: BOM, `;`, valor `1234,56`).

## Fora
- **Editar, excluir, dar baixa e estornar:** o Hub não altera o ProDoctor. A baixa entra pelo Omie (issues 26 e 28).
- **"Copiar cobrança"**, que no finora monta a mensagem para o convênio: fica para depois, se a gestão pedir.

## Critérios de aceite
- [x] A rosca e os três blocos somam o mesmo que a tabela com o filtro correspondente, ao centavo.
- [x] Cada pílula e cada cartão abre a tabela já filtrada, com o filtro visível no endereço.
- [ ] O CSV abre no Excel e tem as mesmas linhas que a tabela.
- [ ] O layout segue as quebras do finora (1200px e 820px) e foi conferido no celular e no computador.

## Resultado
- **Implementada em `255efb0` (03/12/2026).** Este arquivo não tinha sido atualizado.
  - Rosca e blocos: `visao-do-mes.tsx`, com a regra em `src/contas/visao-do-mes.ts` (testada).
  - Exportar: `exportar/route.ts`, com `montarCsv` e auditoria do download.
- **Conferido em 09/12/2026, depois da issue 28.** Os blocos somam pela mesma função da tabela (`totais_contas_filtradas` lê `contas_filtradas`). Comparei os totais com a soma das linhas de `listar_contas` em 48 casos: pagar e receber, as três abas, as quatro situações e os meses 11 e 12/2026, num total de 9.938 linhas. Nenhuma divergência ao centavo.
- **Pílulas e cartões:** abrem a tabela pelo `comFiltros`, com o filtro no endereço (testes em `visao-do-mes.test.ts`).

## Falta (manual)
- Abrir o CSV no Excel e conferir o número de linhas com a tabela.
- Conferir o layout no celular e no computador (quebras de 1200px e 820px).
