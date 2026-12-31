---
status: accepted
---
# A conciliação bancária é feita no Hub, com o extrato lido do Omie

O ADR-0006 deixava a conciliação bancária com o Omie: o financeiro conciliaria lá, e o Hub só leria o resultado. A gestão quer conciliar no Hub, na mesma tela em que já vê as contas, o resultado e as pendências, com o layout da tela de conciliação do finora. Decidido com o usuário em 26/12/2026.

Este ADR altera o ADR-0006 nesse ponto e mantém o resto: o Omie continua sendo o registro do dinheiro e quem faz a baixa.

## Decisões

- **O extrato vem do Omie.** O Hub lê o extrato de cada conta corrente pela API do Omie (`financas/extrato`, `ListarExtrato`) e não importa OFX nem CSV por conta própria. O extrato entra no Omie pela integração bancária do próprio Omie, ligada pelo financeiro em cada conta corrente (decidido em 26/12/2026; issue 56).
- **Fora da Omie.CASH, o extrato também pode vir de um arquivo do banco, em OFX ou CSV** (decidido com o usuário em 31/12/2026; muda a decisão acima, que não previa importar). A Omie.CASH continua só pelo Omie.
  - Uma conta corrente tem uma fonte só: a que já recebe o extrato pelo Omie recusa o arquivo, para a mesma linha não entrar duas vezes.
  - **O arquivo não é guardado,** ao contrário das outras integrações (ADR-0002), porque traz nome e CPF de quem pagou, em geral paciente (ADR-0005). O CPF sai sempre; o nome sai das entradas e das devoluções e fica nas saídas, em que é o fornecedor ou o médico.
  - A linha importada não existe no Omie, então conciliá-la não chama `ConciliarLancCC`.
- **O par de cada linha do extrato é uma conta do Hub:** as contas a pagar e a receber do ProDoctor e as lançadas no Hub (ADR-0008), com a baixa do Omie quando houver (issue 28). É a mesma base das telas de contas, do DRE e do Dashboard.
- **Conciliar no Hub marca a linha como conciliada no Omie** (`financas/contacorrentelancamentos`, `ConciliarLancCC`; desfazer usa `DesconciliarLancCC`). A escrita fica atrás da mesma chave do envio ao Omie, passa pela fila idempotente e vai para a auditoria, como os outros envios (ADR-0006).
- **Linha do extrato sem par vira pendência.** O Hub não cria conta a partir do extrato. A linha fica pendente até alguém lançar a conta pelo caminho normal (ProDoctor ou lançamento no Hub). Depois disso, ela é conciliada com o par.
- **O Hub nunca escreve no ProDoctor** (ADR-0008). Divergência entre o extrato e uma conta do ProDoctor vira pendência.

## Consequences

- O ADR-0006 ganha uma nota apontando para este ADR, e o glossário passa a dizer que a conciliação é feita no Hub.
- O Hub guarda o extrato bruto antes de normalizar, como qualquer integração.
- Não está documentado como se relacionam o código do movimento no extrato (`nCodLancamento`), o código no `ListarMovimentos` (`nCodMovCC`) e o código do lançamento de conta corrente que `ConciliarLancCC` recebe (`nCodLanc`). Isso precisa ser confirmado com um caso real antes de escrever no Omie.
- Os saldos da tela (extrato, sistema, diferença e percentual conciliado) são por conta corrente. A unidade da conta corrente segue o cadastro das contas da Filial e da Matriz (issue 50).
