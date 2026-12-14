# 48 — "Enviar ao Omie" preso em "Lendo a fila…"

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 26, 28 · **Origem:** erro relatado pela gestão em 14/12/2026

## Problema
Ao enviar uma conta a pagar, a confirmação não saía de "Lendo a fila…". Nenhum título chegou ao Omie: `omie_envios` estava vazio.

## Causa
- A leitura da fila levava 2,7 s com o banco livre. Com uma abertura do painel ao mesmo tempo, esperou 14,7 s e foi cancelada por tempo. Nos logs de produção de 14/12/2026, às 13:18, o painel também teve consultas canceladas.
- Cada leitura recalculava, em todas as contas, a unidade, a natureza e o item a partir do texto do plano. A fila do Omie fazia isso três vezes, e a confirmação lia a fila duas vezes.

## Correção
- A confirmação a partir da tela de contas lê a fila uma vez (`lerFilaDasContas`).
- A conta guarda a unidade, a natureza e o item do plano em colunas geradas pelo banco (`natureza_da_conta`, `unidade_do_plano`, `natureza_do_plano`, `item_do_plano`). As regras não mudam. Quem mudar uma dessas funções recria a coluna na mesma migration.
- Se o banco demorar, a mensagem diz que nada foi enviado.

## Critérios de aceite
- [ ] Os resultados das consultas são iguais antes e depois da migration.
- [ ] Migration aplicada e advisor de segurança rodado.
- [ ] Em produção, a confirmação abre com o painel carregando ao mesmo tempo.

## Antes de enviar repasse
O corte dos dois apps é 01/01/2027. A partir daí o repasse entra na fila por médico e lote, sem abater o desconto da Unimed (issue 44) nem juntar o valor da EquipeDoc (issue 46). Resolver antes de enviar qualquer repasse.
