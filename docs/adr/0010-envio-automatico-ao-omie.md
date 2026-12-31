---
status: accepted
---
# O envio ao Omie pode ser automático, e a aprovação passa a ser do pagamento

O ADR-0006 dizia que nada vai sozinho ao Omie e, desde 21/12/2026, que a conta a pagar em aberto só vai depois de aprovada no Hub. A gestão quer que as contas cheguem ao Omie assim que o Hub as lê do ProDoctor, com uma chave para ligar e desligar e com o envio em massa à mão. Decidido com o usuário em 26/12/2026.

Este ADR altera o ADR-0006 nesses dois pontos e mantém o resto: idempotência, bloqueios, chave por app, cliente genérico para paciente e baixa vinda do Omie.

## Decisões

- **Automático por app e por natureza.** Nasce desligado, só o admin muda e vai para a auditoria. Exige o envio do app ligado e a data de corte definida.
- **Conta a receber:** pronta, vai ao Omie depois de cada sincronização do ProDoctor.
- **Conta a pagar do ProDoctor** (alterado com o usuário em 30/12/2026): aprovada no Hub, vai sozinha ao Omie; sem aprovação, não vai. A primeira ideia era enviar sem aprovação e aprovar o pagamento depois, por `AprovarPagamento`. A ajuda do Omie (artigos 5985837, 5985815 e 9232213) mostrou que não serve: só aceita conta que alguém enviou para aprovação na tela do Omie, não aceita conta Omie.CASH, e administrador paga sem aprovação.
- **A conta já paga no ProDoctor não vai sozinha.** Chegaria ao Omie em aberto e poderia ser paga de novo. Continua indo pelo botão.
- **Pago é a baixa do Omie ou a do ProDoctor** (30/12/2026): qualquer uma marca a conta como paga em todas as telas. Com as duas, valem a data e o valor do Omie. Substitui a regra da data de corte do ADR-0006 para o realizado; a data de corte continua dizendo quais contas já pagas vão ao Omie. A diferença entre os dois sistemas continua virando pendência.
- **O Hub não move dinheiro.** O pagamento é concluído no Omie. A documentação do Omie.CASH, lida em 26/12/2026, diz que toda saída de dinheiro exige um token. `LancarPagamento` só registra a baixa e não é usado para pagar.
- **A aprovação vale para quem recebe** (30/12/2026): o título vai com o Pix ou a conta do cadastro do fornecedor no Omie, e trocar esses dados depois da aprovação exige aprovar de novo. Assim, ninguém desvia um pagamento aprovado mudando o cadastro.
- **Conta vencida não vai sozinha** (pedido do usuário em 31/12/2026), a pagar ou a receber: pode já ter sido paga ou recebida por fora. Só vai quando alguém envia, pela linha ou em massa.
- **Só a versão no ar aprova e envia** (31/12/2026): página aberta antes de um deploy é recusada e pede para recarregar. Sem conseguir conferir a versão, o Hub também recusa. A trava vale para o clique, não para o agendador.
- **Conta lançada no Hub** continua aprovada antes de ir, e essa aprovação vale para o pagamento.
- **Repasse:** fica fora do automático e do envio em massa. Continua com aprovar e enviar na tela de Repasses.
- **Conta que mudou no ProDoctor depois de enviada:** continua virando pendência. Nem o automático nem o envio em massa a reenviam.
- **Conta que depende de um recebimento** (a taxa de cartão, por exemplo) só pode ser paga depois da baixa do recebimento. No automático, a taxa de cartão só vai quando todas as vendas do título foram recebidas.
- **Uma fila só no banco** para o automático e o envio em massa, porque centenas de títulos não cabem numa requisição (120 chamadas por minuto por app).

## Em aberto

- Quais contas, além da taxa de cartão, dependem de um recebimento, e qual recebimento libera cada uma.
- Se a operadora deposita o valor cheio e cobra a taxa depois, ou se já deposita sem a taxa. As informações divergem; falta conferir num extrato.

## Consequences

- O título recusado três vezes pelo Omie para de ser tentado sozinho até mudar no ProDoctor ou até alguém enviar à mão.
- Na auditoria, o envio automático aparece como "Sistema"; o envio em massa, com quem pediu.
