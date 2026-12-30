# 57 — Envio automático e em massa ao Omie

Status: ready-for-human

**Tipo:** AFK + verificação manual · **Depende de:** 26, 51 · **Origem:** conversa de 26/12/2026 e [ADR-0010](../adr/0010-envio-automatico-ao-omie.md)

## Primeira entrega: a fila, o automático a receber e o envio em massa
- **Fila no banco** (`omie_fila_de_envio`), com posse, três tentativas e um pedido por título. O agendamento `enviar-omie` roda a cada 15 minutos.
- **Chave do automático a receber** por app, em Cadastros → Omie, só para admin. Antes de ligar, mostra quantos títulos estão prontos e o total.
- **"Enviar todas as prontas"** em Contas a pagar e a receber, para quem tem `enviar_omie`: todos os meses, na unidade escolhida, sem o limite de 100. O banco recusa se a quantidade ou o total mudar até o clique.

### Critérios de aceite
- [x] Só entra na fila automática conta a receber nova, pronta, de app com o automático ligado, e uma vez só.
- [x] O automático espera a sincronização das contas do ProDoctor terminar.
- [x] Título sem aprovação, repasse e título que mudou depois de enviado não entram.
- [x] Título que mudou depois de entrar na fila não vai.
- [x] Desligar o automático tira da fila o que ele pediu e ainda não foi.
- [x] Migration aplicada, advisor de segurança rodado e isolamento do navegador conferido (27/12/2026).
- [x] As confirmações mostram o período de vencimento, o que já venceu e a taxa de cartão (conferido na tela em 28/12/2026).
- [ ] Um envio em massa real conferido no Omie.

## Correções dos primeiros envios de Sabin (29/12/2026)
- **Permissão no Omie:** Stella é a origem do compartilhamento de cadastros e Sabin, o destino. Sabin precisa de "Incluir" em Clientes/Fornecedores (marcado em 29/12/2026); sem ela, o Omie recusa criar o cliente. "Editar" e "Excluir" ficam desmarcados.
- **Cadastro criado pelo Hub entra logo em `omie_registros`.** Antes, até a leitura seguinte, o segundo envio do mesmo cliente repetia o `UpsertCliente`, que o Omie recusava como alteração.
- **Conta a receber num item de despesa não vai** (falta `categoria_de_despesa`). O Omie respondeu "Categoria não cadastrada" para Sindicatos (2.10.87), que existe e está ativa. São itens de folha; o financeiro ainda vai dizer o que são.

## Segunda entrega: aprovação do pagamento e automático a pagar
- Conta a pagar do ProDoctor vai sem aprovação e, já no Omie, aparece como "Aguardando aprovação do pagamento".
- Aprovar no Hub, uma ou várias, chama `AprovarPagamento`. O Hub guarda o `status_aprovacao` que o Omie devolve.
- Conta que depende de um recebimento aparece como "Aguardando recebimento" e não pode ser aprovada antes da baixa dele.
- **A taxa de cartão aponta para a venda** (conferido em 28/12/2026): `conta_pagar_receber_pai` traz o número da conta a receber em 5.789 das 5.823 taxas, e em 5.779 o vencimento é o mesmo. O título da taxa junta as vendas do dia; só deve ser liberado quando todas as contas a receber dele tiverem baixa. As 34 sem ligação precisam de liberação à mão. `lancamento_financeiro` não serve.
- **Parada em 30/12/2026, à espera de escolha.** `AprovarPagamento` só aceita conta que alguém enviou para aprovação na tela do Omie (ver ADR-0010). Caminhos:
  - **A. Aprovar no Hub e a conta vai sozinha ao Omie** (recomendado): o que não foi aprovado não está lá para ser pago. Sem passo manual no Omie. A previsão do Omie não mostra as contas ainda não aprovadas.
  - **B. A conta vai direto e o Hub aprova no Omie:** alguém sem a permissão de aprovar seleciona as contas novas no Omie e clica em "Enviar para Aprovação"; depois o Hub aprova pela API. Não serve para Omie.CASH.

## Limites
- Em 28/12/2026, a prévia dava 1.277 títulos a receber (R$ 433.164,78; 245 já vencidos, R$ 222.523,55), todos de Stella. As contas de Sabin vistas na tela estavam bloqueadas por falta de categoria do Omie (issue 58). A pagar, os 260 prontos eram todos taxa de cartão (R$ 8.812,01).
- A taxa de cartão a receber, se existir, não vai no automático: o título é a soma do dia e mudaria a cada conta nova.
- O teste `supabase/tests/fila_de_envio.sql` passou num Postgres local com as tabelas vizinhas simuladas.
