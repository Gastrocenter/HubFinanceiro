---
status: accepted
---
# O envio ao Omie pode ser automático, e a aprovação passa a ser do pagamento

O ADR-0006 dizia que nada vai sozinho ao Omie e, desde 21/12/2026, que a conta a pagar em aberto só vai depois de aprovada no Hub. A gestão quer que as contas cheguem ao Omie assim que o Hub as lê do ProDoctor, com uma chave para ligar e desligar e com o envio em massa à mão. Decidido com o usuário em 26/12/2026.

Este ADR altera o ADR-0006 nesses dois pontos e mantém o resto: idempotência, bloqueios, chave por app, cliente genérico para paciente e baixa vinda do Omie.

## Decisões

- **Automático por app e por natureza.** Nasce desligado, só o admin muda e vai para a auditoria. Exige o envio do app ligado e a data de corte definida.
- **Conta a receber:** pronta, vai ao Omie depois de cada sincronização do ProDoctor.
- **Conta a pagar do ProDoctor:** vai ao Omie sem aprovação e, já lá, espera no Hub a **aprovação do pagamento**. Aprovar no Hub libera a conta no Omie (`AprovarPagamento`). O automático de contas a pagar só existe depois disso pronto; até lá, vale a aprovação antes do envio (21/12/2026).
- **O Hub não move dinheiro.** O pagamento é concluído no Omie. A documentação do Omie.CASH, lida em 26/12/2026, diz que toda saída de dinheiro exige um token. `LancarPagamento` só registra a baixa e não é usado para pagar.
- **Conta lançada no Hub** continua aprovada antes de ir, e essa aprovação vale para o pagamento.
- **Repasse:** fica fora do automático e do envio em massa. Continua com aprovar e enviar na tela de Repasses.
- **Conta que mudou no ProDoctor depois de enviada:** continua virando pendência. Nem o automático nem o envio em massa a reenviam.
- **Conta que depende de um recebimento** (a taxa de cartão, por exemplo) só pode ser paga depois da baixa do recebimento.
- **Uma fila só no banco** para o automático e o envio em massa, porque centenas de títulos não cabem numa requisição (120 chamadas por minuto por app).

## Em aberto

- Quais contas, além da taxa de cartão, dependem de um recebimento, e qual recebimento libera cada uma.
- Se a operadora deposita o valor cheio e cobra a taxa depois, ou se já deposita sem a taxa. As informações divergem; falta conferir num extrato.
- **Como fica a aprovação do pagamento.** A decisão acima supunha que `AprovarPagamento` liberaria qualquer conta enviada. Pela ajuda do Omie (artigos 5985837, 5985815 e 9232213, lidos em 30/12/2026), não libera:
  - só aceita conta **pendente de aprovação**; conta "sem aprovação" é recusada, e conta Omie.CASH também;
  - a conta só fica pendente quando um usuário sem a permissão de aprovar clica em "Enviar para Aprovação" no Omie (dá para fazer em lote). A API de contas a pagar não tem chamada para isso;
  - o bloqueio vale só para usuário sem a permissão "Aprovar Pagamentos do Módulo de Finanças"; administrador paga sem aprovação.
  - Em 30/12/2026, todos os títulos a pagar lidos dos dois apps estavam `SEM_APROVACAO`.
  Os caminhos estão na issue 57, à espera da escolha do usuário.

## Consequences

- O título recusado três vezes pelo Omie para de ser tentado sozinho até mudar no ProDoctor ou até alguém enviar à mão.
- Na auditoria, o envio automático aparece como "Sistema"; o envio em massa, com quem pediu.
