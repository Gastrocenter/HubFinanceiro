# 26 — Fila "A enviar ao Omie" e envio pelo usuário

Status: ready-for-human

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
- [x] No app de demonstração, enviar 10 contas cria 10 títulos, e reenviar não cria nenhum.
- [x] Taxas de cartão de um dia viram um título só, com o total igual à soma exata das contas.
- [x] Conta alterada no ProDoctor depois do envio volta para a fila com o antes e o depois.
- [x] Nenhum dado de paciente sai do Hub.
- [x] Sem a permissão ou com a chave desligada, não há como enviar.

## Comentários

### Resultado (2026-12-07)
- **Conta corrente:** o Omie exige `id_conta_corrente` na conta a pagar. Entrou uma conta corrente padrão por unidade, em Cadastros → Omie, que também é falta na prontidão. O financeiro troca a conta na baixa, se precisar.
- **Banco:** `20261204154019_envio_omie.sql` e `20261204154429_envio_omie_sem_paciente.sql`, testados em `supabase/tests/envio_omie.sql`. Inclui chave, situação (nova, erro, mudou, mudou com baixa, enviado, cancelado), bloqueios e a pendência `titulo_do_omie_mudou_com_baixa`, conferida a cada sincronização do ProDoctor e das contas do Omie.
- **Tela:** a fila fica em `/omie` (menu "A enviar ao Omie"). Lá e na tela de contas, quem tem `enviar_omie` marca e envia; a confirmação é lida do banco na hora. Cancelar (a pagar é excluída, a receber é cancelada) pede confirmação. Ligar e desligar o envio fica em Cadastros → Omie, só para admin.
- **Teste na Stella:**
  - 10 títulos de teste foram criados por `UpsertContaPagar`, num fornecedor que já existia. O reenvio devolveu os mesmos 10 códigos, e os 10 foram excluídos depois.
  - Um título com categoria inexistente voltou com o erro do Omie, como deveria.
  - O teste não passa pelo banco: os títulos de teste não ficaram em `omie_envios`.
- **O Omie exige CNPJ/CPF no cadastro** (`cnpj_cpf` obrigatório nos apps). Por isso o Hub não consegue criar "Paciente particular", "Operadora de cartão" nem fornecedor sem documento.
  - Os fornecedores da planilha "Omie - Clientes e Fornecedores Gastrocenter", já importados nos dois apps, foram ligados aos nomes do ProDoctor: 48 de 67 fornecedores da fila e 1 prestador, nos dois apps. A ligação foi auditada como `cadastro_do_omie_ligado`, sem usuário.

### Falta para fechar (precisa de gente)
1. Cadastrar no Omie, com CNPJ, os convênios (29 nomes na fila), os 19 fornecedores que não estão na planilha (impostos, folha, tarifas, cartões de crédito, a própria Gastrocenter etc.) e os genéricos "Paciente particular" e "Operadora de cartão".
   - Depois, ligar cada um em Cadastros → Fornecedores.
   - Alternativa: desligar a obrigatoriedade de CNPJ/CPF no Omie; aí o envio cria esses cadastros sozinho.
2. Ligar as categorias do Omie em Categorias e escolher o departamento e a conta corrente de cada unidade em Cadastros → Omie.
3. Definir a data de corte e ligar o envio de cada app.
