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

## Resultado 2026-12-22 — fila de trabalho no lugar do resumo
Decidido com o usuário em 22/12/2026, depois da revisão de design da tela de contas a pagar.
- **Abertura:** a tela abre no mês inteiro, com a fila de trabalho no topo. Ela substitui as pílulas de situação, os chips do Omie e a frase de totais.
  - **Prazo:** Mês inteiro, Vencidas (todos os meses), Vencem em 7 dias e Pagas no mês. Os números vêm do banco (`totais_contas_filtradas`).
  - **Etapa:** Esperando aprovação, Prontas, Com erro e No Omie. Devolvidas, Bloqueadas e Mudaram só aparecem quando têm conta. A contagem é sobre as contas do prazo escolhido.
  - Os dois grupos se combinam (`src/contas/fila-de-trabalho.ts`).
- **Vencidas de todos os meses** (`?fila=vencidas`): a tabela sai do "um mês por vez" da issue 12 só nesse recorte, que vai até ontem. Mudar o período ou a situação sai do recorte.
- **Resumo removido:** saem a rosca, os blocos, Aguardando e Últimas baixas, junto com o `?resumo=1`. Quem analisa é o Dashboard (issue 54).
- **Tabela:**
  - Etapa (`src/contas/etapa.ts`) é uma coluna só, ordenada pelo fluxo, que junta a situação e o Omie.
  - O vencimento mostra o prazo ("venceu há 5 dias", "vence amanhã"; `src/contas/prazo.ts`).
  - A coluna Ação tem o próximo passo (Aprovar, Enviar ou Comprovante) e um menu ⋯ com Devolver e Excluir ou cancelar no Omie.
  - Entrada, Pagamento, Nº e Item ficam escondidas por padrão. As colunas escolhidas ficam guardadas no navegador.
  - O cabeçalho fica fixo.
  - No celular, cada linha vira um cartão.
- **Seleção:**
  - O envio passa a ser só pelas contas marcadas: sai o "Enviar todas as prontas", que mandava até 100 títulos fora da tela.
  - A barra das marcadas mostra a quantidade e o total, com Aprovar, Enviar e Limpar.
  - A seleção só considera as linhas à vista: antes, as escondidas pela busca iam junto.
  - O cabeçalho marca todas as do filtro. Shift+clique marca um intervalo, Esc desmarca e "/" vai para a busca.
- **Filtros ligados:** viram chips com ✕ e "Limpar tudo". A tabela vazia tem "Limpar filtros".
- **Totais:** são sempre do que está na tabela. Com uma etapa escolhida, a soma é a da etapa (exceção registrada em CODING_STANDARDS.md).

## Resultado 2026-12-30 — detalhe da conta e forma de pagamento
Pedido do usuário. O ProDoctor já mandava estes dados e o Hub já os guardava (exportação `ContasPagarReceber`, 35 campos, a única rota da API com contas a pagar e a receber).
- Clicar na linha, ou no nome, abre um **pop-up** com forma de pagamento, banco ou caixa, histórico, fatura do convênio, lote do repasse, taxa do cartão, valor pago e a venda ligada à taxa (ou a taxa ligada à venda). Os botões são os mesmos da linha.
- Coluna **Forma** (à vista em Contas a pagar; em "Colunas" em Contas a receber) e filtro por forma, que vale para a tabela, o resumo e o Exportar.
- O aviso "Falta Pix ou conta no Omie" só aparece em Pix, DOC/TED ou forma não informada (`pedePixOuConta`).
- Continua fora: nome de quem lançou e deu baixa, cheque, e histórico e documento de paciente (D-1 da issue 08b).
