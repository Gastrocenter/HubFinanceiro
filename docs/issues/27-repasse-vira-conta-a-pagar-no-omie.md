# 27 — Repasse médico vira conta a pagar no Omie

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 26 · **Origem:** ADR-0006

> **Mudança de 16/12/2026 — um título por mês, não por lote.** O repasse vai ao Omie como **um título por médico e por mês**, com o valor a pagar da tela de repasses (o lote já com o desconto da Unimed), e passa por aprovação antes ([issue 51](51-aprovacao-na-linha-e-fim-da-fila-ao-omie.md)). Continua valendo o resto: categoria do repasse, fornecedor PJ com CNPJ e repasse lançado à mão virando pendência.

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

### Resultado (2026-12-17) — um título por médico, unidade e mês
- **Decisões de 17/12/2026 (Yuri):**
  - O débito é de cada unidade, porque Stella e Sabin são empresas diferentes, com CNPJs e apps do Omie próprios (confirmado por Yuri em 17/12/2026). O débito da Sabin só abate o repasse da Sabin. Muda a regra da issue 44, que somava as unidades; a tela de repasses segue a mesma regra, e Todas mostra a soma.
  - O título vence no dia 20 do mês seguinte ao do repasse.
- **Banco:** `20261217103624_repasse_mensal_no_omie.sql`.
  - `partes_de_repasse()` dá a parte de cada lote em cada unidade, arredondada uma vez (a maior absorve o centavo).
  - `repasse_mensal_por_unidade()` dá o saldo mês a mês por médico e unidade: anterior, do mês, a pagar e para o próximo.
  - `titulos_do_omie()` passa a ter um título `HUB-RPM-<UNIDADE>-<médico>-<AAAAMM>` por mês com valor a pagar maior que zero. Mês em débito não vira título.
  - A origem guarda o mês, os lotes, o débito anterior e a soma do mês. Um lote novo no mês, depois do envio, volta como "mudou".
- **Envio:** o número do documento é `RP AAAA-MM`. A observação diz o médico, o mês, os lotes e o débito abatido.
- **Tela:** `src/repasses/saldo.ts` faz a mesma conta por unidade. O extrato mostra de que unidade veio o débito e, para quem tem as duas unidades, o valor a pagar de cada uma.
- **Entra no Omie** o mês de repasse que começa a partir da data de corte (hoje 01/01/2027, nos dois apps), como era com o lote. O repasse de dez/2026, que vence em 20/01/2027, não entra; o débito de dezembro abate janeiro.
- **Fica para a issue 51:** aprovar antes de enviar. Até lá, o título do mês aparece na fila assim que o primeiro lote do mês chega, e não espera o mês fechar.
