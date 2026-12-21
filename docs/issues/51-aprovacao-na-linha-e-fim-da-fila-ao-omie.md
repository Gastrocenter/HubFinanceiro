# 51 — Aprovação na linha da conta e o fim da fila "A enviar ao Omie"

Status: ready-for-agent

**Tipo:** AFK + verificação manual · **Depende de:** 26, 44 · **Origem:** reunião de 14/12/2026 e decisão de 16/12/2026

## Contexto
O envio ao Omie tem hoje duas portas: a fila `/omie` e o botão dentro de Contas a pagar e a receber. A fila virou uma tela de leitura de tudo o que existe — bloqueios, mudanças, erros, enviados — e quem trabalha tem de sair da conta para entendê-la. A decisão de 16/12/2026 é o contrário: **a conta se resolve onde ela está**. O estado e o botão ficam na linha; a fila deixa de existir como tela.

Esta issue tem duas entregas. A primeira é o repasse (fase 1 do plano, porque nenhum repasse vai ao Omie antes dela). A segunda são as contas, depois do Dashboard.

## O que construir

### Estados
Cada conta (a pagar, a receber e repasse) tem um estado visível na linha:

| Estado | Quem põe | O que significa |
|---|---|---|
| `pendente` | o lançamento (issue 52) | esperando aprovação |
| `aprovada` | quem aprova | liberada para o Omie |
| `enviada` | quem envia | está no Omie, em aberto |
| `paga` | o Omie (issue 28) | baixa confirmada |
| `comprovante` | o Omie (issue 28) | comprovante recebido |
| `devolvida` | quem aprova | voltou para quem lançou, com motivo |
| `bloqueada` | a prontidão | falta unidade, categoria do Omie ou fornecedor com documento |

- **Conta do ProDoctor nasce `aprovada`.** O ProDoctor é a fonte e a conferência é a da issue 08; sem isso seriam 1.600 contas por mês passando por um clique. Confirmar na reunião de 17/12 (fase 0, item 2).
- **Conta lançada no Hub nasce `pendente`** (issue 52).
- **Repasse sempre passa por aprovação**, mesmo vindo do ProDoctor.
- De `pendente`: **Aprovar** ou **Devolver**, com motivo que fica na auditoria.
- De `aprovada`: **Enviar ao Omie**, só com `enviar_omie`.
- De `enviada`: **Ver no Omie** e **Cancelar envio**, com a regra da issue 26 (a pagar é excluída, a receber é cancelada).
- `paga` e `comprovante` vêm da baixa e não têm botão.

### Para onde vai cada parte da fila
| O que a fila mostrava | Para onde vai |
|---|---|
| Contas prontas para enviar | A própria tabela, com o filtro "Aprovadas" |
| Contas bloqueadas e o motivo | A linha, com a etiqueta `bloqueada` e o motivo; filtro "Bloqueadas" |
| Mudou no ProDoctor depois do envio | Pendência na Conferência, com o antes e o depois |
| Erro do Omie | A linha, com a mensagem; filtro "Com erro" |
| Enviadas e canceladas | A coluna de situação da linha |
| Chave liga/desliga por app | Continua em Cadastros → Omie, só para admin |

- A tela `/omie` e o item do menu somem. `/omie` redireciona para `/contas/pagar?aprovacao=aprovada`.
- **O envio em lote continua** para as contas do ProDoctor: elas já nascem aprovadas e são muitas. O botão "Enviar todas as aprovadas" fica no topo da tabela, com a mesma confirmação de hoje (quantas, total, o que será criado). O envio de uma linha é o caminho principal; o lote é a exceção das contas do ProDoctor.

### Permissões
- Três ações já existem em `src/dominio/permissoes.ts` e não têm tela: `lancar_despesa`, `aprovar_despesa` e `pagar_despesa`.
- `aprovar_despesa` libera Aprovar e Devolver; `enviar_omie` libera Enviar e Cancelar; `pagar_despesa` vê os dados bancários do fornecedor (issue 53).
- **Ninguém aprova o que lançou.** O Hub mostra o botão desabilitado com o motivo ("você lançou esta conta").
- A alçada por valor e o segundo nível ficam para a fase de permissões, depois da matriz da Raíssa e da Sabrina.

### Onde aparece
- Contas a pagar e Contas a receber (issue 30).
- Repasses (issue 37), onde a linha é do médico e o valor é o a pagar do mês (issue 27).
- O Dashboard **não** aprova nem envia (issue 54): ele mostra quantos estão pendentes e leva para a tela dona.

## Critérios de aceite
- [ ] A conta do ProDoctor aparece aprovada e vai ao Omie pelo botão da linha.
- [ ] A conta lançada no Hub só vai ao Omie depois de aprovada por outra pessoa.
- [ ] Quem lançou vê Aprovar desabilitado, com o motivo.
- [ ] Conta bloqueada mostra na linha o que falta, e o filtro "Bloqueadas" a encontra.
- [ ] Mudança no ProDoctor depois do envio vira pendência na Conferência, e não some.
- [ ] O repasse de um médico só vai ao Omie depois de aprovado, com o valor a pagar do mês.
- [ ] `/omie` redireciona e o item sai do menu, sem quebrar a busca (⌘K) nem o assistente.
- [ ] A confirmação de envio continua lendo do banco na hora (issue 48).
- [ ] Toda ação (lançar, aprovar, devolver, enviar, cancelar) fica na auditoria com autor e hora.

## Resultado 2026-12-17 — primeira entrega: o repasse
- Tabela `omie_aprovacoes`: uma linha por decisão (aprovado ou devolvido, com motivo), com a origem do título no momento. Vale a última, e só para a mesma origem: mudou o valor, um lote ou o recebedor, o repasse volta a esperar aprovação.
- `titulos_do_omie` põe no repasse o bloqueio `sem_aprovacao` ou `devolvido`. O envio já recusava título bloqueado, então nem a fila `/omie` nem o envio em lote mandam repasse sem aprovação.
- `registrar_aprovacao_omie` relê o título, recusa se o valor não é o que a pessoa viu na tela, exige motivo para devolver e grava a auditoria (`repasse_aprovado`, `repasse_devolvido`).
- Na tela de repasses, a coluna **Omie** aparece no mês que tem repasse no Omie (a partir da data de corte). Cada médico mostra um estado por unidade: esperando aprovação, devolvido, aprovado, aprovado mas bloqueado (com o que falta), no Omie. Aprovar e Devolver para `aprovar_despesa`; Enviar ao Omie para `enviar_omie`.
- Quem aprova: o perfil aprovador e, desde 17/12/2026, todo admin (Yuri). Admin e financeiro enviam, então o admin pode aprovar e enviar o mesmo repasse: não há trava de "quem aprovou não envia". A alçada fica para a fase de permissões. "Ninguém aprova o que lançou" vale para a conta lançada no Hub (issue 52); o repasse vem do ProDoctor.
- Testes: `supabase/tests/aprovacao_repasse.sql` e `src/omie/aprovacao.test.ts`.
- Falta desta issue: as contas a pagar e a receber na linha, o fim da tela `/omie` e o envio em lote no topo da tabela.

## Resultado 2026-12-18 — segunda entrega: contas a pagar e a receber
- A coluna **Omie** de Contas a pagar e a receber mostra o estado de cada conta: aprovada, bloqueada (com o que falta), erro no envio (com a mensagem do Omie), mudou no ProDoctor, no Omie, ou não vai ao Omie. O estado vem da prontidão e de `omie_envios`/`omie_envio_contas`, sem montar a fila inteira.
- **Conta do ProDoctor nasce aprovada**, como já era na fila (clicar em enviar é a aprovação, ADR-0006). Ainda falta confirmar por escrito (fase 0, item 2 do plano pós-reunião).
- Na linha: **Enviar** (aprovada), **Enviar de novo** (erro ou mudou) e **Excluir/Cancelar no Omie** (mudou), só para `enviar_omie` com o app ligado. A confirmação continua lendo do banco na hora (issue 48).
- No topo da tabela: **Enviar todas as aprovadas**, até 100 contas por vez, com a mesma confirmação. Contas que mudaram não entram no lote: reenviar é decisão da linha.
- Filtros `?aprovacao=`: Aprovadas, Bloqueadas, Com erro, Mudaram, Enviadas, com a contagem de cada um. Valem com os outros filtros da tela.
- **Mudou no ProDoctor depois do envio vira pendência na Conferência** (`titulo_do_omie_mudou`, com o antes, o depois e as contas), que leva à linha da conta e fecha sozinha quando o título é reenviado ou cancelado. Enviar e cancelar conferem de novo na hora. Migration `20261218172222_titulo_do_omie_mudou_vira_pendencia.sql`; teste em `supabase/tests/envio_omie.sql`.
- A tela `/omie` e o item do menu saíram. `/omie` redireciona para `/contas/pagar?aprovacao=aprovada`; a busca por "omie" acha Contas a pagar. A chave liga/desliga e a data de corte continuam em Cadastros → Omie.

**Ainda não feito:**
- Conta lançada no Hub nascendo pendente, Aprovar/Devolver nas contas e "ninguém aprova o que lançou": dependem da issue 52 (lançar contas no Hub).
- "Ver no Omie" na linha: o Hub não tem o endereço do título no Omie.
- O filtro do Omie não vale para o Exportar, que lê os filtros do banco.

## Resultado 2026-12-21 — a conta a pagar passa por aprovação
Decidido com o usuário em 21/12/2026, no lugar da proposta "conta do ProDoctor nasce aprovada", que não tinha sido confirmada. O fluxo é: uma pessoa aprova no Hub, a conta vai ao Omie, o financeiro paga lá, e o Hub mostra "Pago no Omie" com o comprovante (issue 28).
- **Passam por aprovação:** as contas a pagar em aberto no ProDoctor. **Vão sem:** a taxa de cartão, as contas a receber e a conta já paga no ProDoctor (depois do corte, ela vai só para a baixa). A regra fica no banco, em `conta_pede_aprovacao`.
- **Aprovar e enviar são passos separados**, como no repasse. Aprovar e Devolver (com motivo) são para quem tem `aprovar_despesa`; Enviar continua com `enviar_omie`.
- **Aprovar várias:** quem aprova marca as contas na tabela e usa "Aprovar selecionadas", que confirma a quantidade e o total. São até 200 de cada vez, com uma leitura da fila só.
- A aprovação vale para a origem do título (vencimento, valor, unidade, item, fornecedor). Se o ProDoctor mudar a conta, ela volta a esperar aprovação. `titulos_do_omie` põe `sem_aprovacao` ou `devolvido` na conta, e o envio já recusa título bloqueado.
- `registrar_aprovacoes_omie` aprova ou devolve um lote. Ela relê os títulos, recusa tudo se algum valor não é o que a pessoa viu e audita cada um (`conta_aprovada`, `conta_devolvida`). A `registrar_aprovacao_omie` do repasse passa a chamá-la.
- `prontidao_omie_das_contas` devolve a aprovação de cada conta para a tabela, com o valor do título e quem decidiu. A origem é montada por `origem_da_conta_no_omie`, a mesma da fila.
- **Na tela:** os filtros novos "Esperando aprovação" e "Devolvidas" aparecem só em Contas a pagar. "Aprovadas" virou "Prontas para enviar". A conta que não passa por aprovação aparece como "Pronta", e a aprovada como "Aprovada", com quem aprovou e quando. O lote de envio virou "Enviar todas as prontas".
- Com os dados de 21/12/2026, 353 contas a pagar em aberto ficariam esperando aprovação.
- Migration `20261221224839_aprovacao_das_contas_a_pagar.sql`. Testes em `supabase/tests/envio_omie.sql`, `supabase/tests/aprovacao_repasse.sql` e `src/omie/estado-da-conta.test.ts`.
- **Ainda em aberto:** a alçada por valor e o segundo nível (fase de permissões), e se "quem aprovou não envia".
