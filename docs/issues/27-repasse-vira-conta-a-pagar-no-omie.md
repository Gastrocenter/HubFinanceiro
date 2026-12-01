# 27 — Repasse médico vira conta a pagar no Omie

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 26 · **Origem:** ADR-0006

## Contexto
O ProDoctor já calcula o repasse (issue 07), mas quase não o lança nas próprias contas a pagar: em 01/12/2026, só 28 contas pagas tinham "repasse" no nome. Por isso a conta a pagar do repasse é gerada pelo Hub, a partir do relatório de repasses, e entra na fila da issue 26.

## O que construir
- Cada lote de repasse (título) gera uma conta a pagar por unidade que tiver parte nele.
  - O valor de cada unidade sai da aba dela (`resumo_repasses`, issue 13), arredondado uma vez. As partes somam o lote ao centavo.
  - O vencimento é a data do repasse no ProDoctor.
  - O fornecedor é o médico PJ, com CNPJ e razão social do Hub (issue 25). Sem esses dados, a conta aparece na fila bloqueada, com o motivo.
- **Repasse lançado à mão** nas contas do ProDoctor (conta com "repasse" no item, do mesmo médico e do mesmo mês) vira pendência e não vai para a fila. Assim o repasse não vai em dobro.
- **Lote alterado no ProDoctor** depois do envio segue a regra da issue 26: volta para a fila com o antes e o depois.

## Critérios de aceite
- [ ] Um lote com procedimentos das duas unidades gera duas contas, e a soma delas é igual ao lote.
- [ ] Médico sem CNPJ: a conta fica bloqueada na fila, com o motivo.
- [ ] O repasse lançado à mão no ProDoctor abre pendência e não é enviado.
