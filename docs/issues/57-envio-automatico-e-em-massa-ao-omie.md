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

## Segunda entrega: automático a pagar e "Pago"
Caminho escolhido em 30/12/2026 (ver ADR-0010): aprovar no Hub manda a conta ao Omie.

- [x] Chave do automático a pagar por app, separada da de receber, desligada no começo. Antes de ligar, mostra o que iria na hora.
- [x] Só vai sozinha a conta aprovada e em aberto. A sem aprovação, a já paga no ProDoctor e o repasse não vão.
- [x] A taxa de cartão vai quando todas as vendas do título foram recebidas (`conta_pagar_receber_pai`).
- [x] A conta aparece como "Pago" ou "Recebido" com a baixa do Omie ou a do ProDoctor, e o detalhe diz o que falta no Omie.
- [x] Migration aplicada, testes SQL, advisor de segurança e isolamento do navegador.
- [ ] Uma conta aprovada chegando sozinha ao Omie, conferida lá.

Conferido em 30/12/2026, só lendo: a taxa em aberto sempre tem a venda ainda a receber (2.172 contas), e o ProDoctor baixa as duas juntas (3.652). Ligar a chave naquele dia mandaria 8 contas já aprovadas, R$ 68.830,51, todas com vencimento em 01/12.

### Conta vencida só no envio manual
Pedido em 31/12/2026. O automático, a pagar e a receber, não manda conta com vencimento anterior a hoje; a que vence hoje ainda vai. A que vencer esperando na fila sai dela. A vencida continua indo pelo botão da linha e por "Enviar todas as prontas", cuja confirmação mostra quantas já venceram. Vale também para a taxa de cartão: como a venda costuma ser baixada depois do vencimento, a maior parte das taxas passa a depender do botão.

### Conta excluída no Omie
Pedido em 30/12/2026, para apagar os envios de teste. A conta enviada que alguém exclui no Omie volta a poder ser enviada:

- a pagar com aprovação: volta "Devolvida", com o motivo e a data; aprovada de novo, segue o caminho normal;
- taxa de cartão e a receber: voltam como "Excluída no Omie", com o botão de enviar; o automático não as reenvia;
- não abre mais pendência na Conferência; o registro fica na auditoria.

### Conta de pagamento e conta de recebimento
Pedido em 30/12/2026. Em Ligações e envio, cada unidade tem duas contas correntes do Omie: a de pagamento (contas a pagar e repasse) e a de recebimento (contas a receber). A escolha antiga vale para as duas até alguém mudar. O pagamento pela Omie.CASH, com o token, é feito no Omie pelo administrador da conta: a API não aprova nem paga pela Omie.CASH (ajuda do Omie, artigos 5985837 e 6909548, lidos em 30/12/2026).

### Pix ou conta do fornecedor no título
Pedido em 30/12/2026. Quando a conta de pagamento da unidade é a Omie.CASH (banco 450), a conta a pagar aprovada e o repasse aprovado vão ao Omie com o Pix ou, sem ele, a conta bancária do cadastro do fornecedor no Omie (`cnab_integracao_bancaria`, forma `TRA`, finalidade `01.3` para Pix e `01` para conta).
- A aprovação guarda o md5 desses dados. Mudou o Pix ou a conta, ou foram preenchidos depois, a conta volta a esperar aprovação. O que já está no Omie não muda.
- Sem Pix nem conta, a tela avisa "Falta Pix ou conta no Omie"; o envio continua permitido, porque boleto e imposto não usam esses dados. Em Fornecedores, o filtro "Sem Pix ou conta no Omie" lista quem completar.
- Conta já paga no ProDoctor vai sem dados de pagamento. O Hub não guarda o Pix nem a conta no registro do envio.
- Conferido em 31/12/2026 com um título real: a tela do Omie mostra a transferência por chave Pix preenchida.

### Página desatualizada não aprova nem envia
Pedido em 31/12/2026. Em 30/12/2026, dois envios saíram sem o Pix porque a página tinha sido aberta antes do deploy: a Vercel continua atendendo a página aberta com a versão antiga (até 12 horas). Agora, antes de aprovar, devolver, enviar ou cancelar um título, o servidor pergunta a `/api/versao`, no endereço de produção, qual versão está no ar. Se for outra, ou se não houver resposta, recusa sem gravar nada e pede para recarregar. O envio automático não passa por aqui: o agendador já usa a versão no ar. Páginas abertas antes desta entrega ainda não têm a trava.

O envio em massa a pagar continua mandando a taxa de cartão sem esperar a venda; a confirmação mostra quanto é.

## Limites
- Em 28/12/2026, a prévia dava 1.277 títulos a receber (R$ 433.164,78; 245 já vencidos, R$ 222.523,55), todos de Stella. As contas de Sabin vistas na tela estavam bloqueadas por falta de categoria do Omie (issue 58). A pagar, os 260 prontos eram todos taxa de cartão (R$ 8.812,01).
- A taxa de cartão a receber, se existir, não vai no automático: o título é a soma do dia e mudaria a cada conta nova.
- O teste `supabase/tests/fila_de_envio.sql` passou num Postgres local com as tabelas vizinhas simuladas.
