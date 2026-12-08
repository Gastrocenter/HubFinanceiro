# 27 — Repasse médico vira conta a pagar no Omie

Status: ready-for-human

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
- [x] Um lote com procedimentos das duas unidades gera duas contas, e a soma delas é igual ao lote.
- [x] Médico sem CNPJ: a conta fica bloqueada na fila, com o motivo.
- [x] O repasse lançado à mão no ProDoctor abre pendência e não é enviado.

## Comentários

### Resultado (2026-12-08)
- **Banco:** `20261208054145_repasse_no_omie.sql`, testado em `supabase/tests/repasse_omie.sql`. O teste de `envio_omie.sql` continua passando.
- **Lote:** cada título de repasse (um lote de um profissional) vira um título do Omie por unidade, com a chave `HUB-RP-<UNIDADE>-<id>`.
  - A parte de cada unidade é arredondada uma vez. A maior parte absorve o centavo que falta, para a soma dar o lote. Hoje nenhum lote precisa desse ajuste.
  - A parte de convênio sem unidade (hoje, "Sabin Sinai") fica bloqueada com "sem unidade" até o convênio ganhar unidade em Cadastros.
- **Categoria:** o repasse usa a categoria do Omie ligada ao item "Repasse Honorários Médicos" (`item_do_repasse()`), inclusive o de TNI.
- **Fornecedor:** o médico PJ com o CNPJ e a razão social do Hub.
  - Se o app já tem um cadastro com esse CNPJ, o título vai nele.
  - Senão, o envio cria `HUB-MEDICO-<id>` com o CNPJ, que o Omie exige.
  - Sem PJ, o título fica bloqueado com "médico sem CNPJ e razão social no Hub".
- **Quando entra:** com data do repasse a partir da data de corte do app. Sem data de corte o repasse não entra, porque não tem "em aberto" como a conta.
- **Repasse lançado à mão:** conta a pagar com "repasse" no item, cujo fornecedor tem o nome (sem acento e caixa) de um profissional com repasse no mesmo mês do vencimento.
  - A conta sai da fila e abre a pendência `repasse_lancado_a_mao`, que fecha sozinha quando a conta deixa de casar.
  - Resolver à mão diz "não é o mesmo repasse": a conta volta para a fila e a pendência não reabre.
  - A conferência roda a cada sincronização de contas, de repasses e das contas do Omie.
  - Em 08/12/2026, 10 das 28 contas de repasse de outubro casam por nome, de 5 médicos. As outras estão no nome de uma empresa ou de outra pessoa e não casam, porque o Hub só compara nomes. As pendências abrem na próxima sincronização.

### Falta para fechar (precisa de gente)
1. Cadastrar o CNPJ e a razão social dos médicos PJ em Cadastros (hoje 0 de 35).
2. Ligar a categoria do Omie ao item "Repasse Honorários Médicos" e dar unidade ao convênio "Sabin Sinai".
3. Definir a data de corte de cada app: é ela que põe os repasses na fila.
