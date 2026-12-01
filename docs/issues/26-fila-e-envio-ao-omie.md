# 26 — Fila "A enviar ao Omie" e envio pelo usuário

Status: ready-for-agent

**Tipo:** AFK + verificação manual no app de demonstração · **Depende de:** 25 · **Origem:** ADR-0006

## Contexto
O Hub comanda o Omie, mas nada é enviado sozinho: o usuário do Hub escolhe o que vai e clica em enviar. Clicar é a aprovação. O pagamento continua sendo feito no Omie e no banco, então quem envia não é necessariamente quem paga.

## O que construir
- **Permissão nova** "enviar ao Omie", para admin e financeiro.
- **Chave liga/desliga** por app (ADR-0003). Desligada, a fila aparece, mas o botão de enviar não.
- **Fila "A enviar ao Omie":** reúne as contas do ProDoctor que ainda não foram enviadas e vencem a partir da data de corte do app (ou estão em aberto), mais os repasses gerados (issue 27).
  - Fora da fila ficam abertura e fechamento de caixa (raiz 0), transferências entre contas e transição de sistema. Investimento e Retirada entram.
- **Envio em lote:** na fila e na tela de contas. A confirmação mostra:
  - quantas contas e o total;
  - para qual app vai cada parte;
  - quais fornecedores e clientes serão criados no Omie.
- **Bloqueios:** o envio fica desligado, com o motivo escrito, para conta sem unidade, sem categoria do Omie ligada ou já enviada.
- **No envio:**
  - Fornecedor ou cliente que ainda não existe é criado por `UpsertCliente`, com `codigo_cliente_integracao`.
  - Cada título leva `codigo_lancamento_integracao` derivado da origem no ProDoctor, então reenviar não duplica.
  - Os títulos vão com a categoria e o departamento ligados.
- **Paciente:** a receita de particular vai no cliente genérico "Paciente particular" do app, sem nome nem CPF (ADR-0005).
- **Taxa de cartão:** as contas de taxa de cartão viram um título por dia e por unidade, com a soma exata. O Hub guarda quais contas compõem cada título.
- **Mudança no ProDoctor depois do envio:**
  - a conta volta para a fila como "mudou no ProDoctor", mostrando o antes e o depois;
  - o usuário reenvia (`Upsert` do título em aberto) ou cancela o título;
  - se o título já tiver baixa no Omie, vira pendência e não volta para a fila.
- **Auditoria:** quem enviou, quando, o que foi e o que o Omie respondeu. Erro do Omie fica visível na conta, que continua na fila.
- **A verificar ao começar:** se o Omie exige a conta corrente (`id_conta_corrente`) já na inclusão do título. Se exigir, entra um de-para de conta bancária por app.

## Critérios de aceite
- [ ] No app de demonstração, enviar 10 contas cria 10 títulos, e reenviar não cria nenhum.
- [ ] Taxas de cartão de um dia viram um título só, com o total igual à soma exata das contas.
- [ ] Conta alterada no ProDoctor depois do envio volta para a fila com o antes e o depois.
- [ ] Nenhum dado de paciente sai do Hub.
- [ ] Sem a permissão ou com a chave desligada, não há como enviar.
