# 56 — Conciliação bancária no Hub

Status: ready-for-human — tela, banco e regras prontos (29/12/2026); falta ligar a integração bancária no Omie, conferir um caso real e ligar a escrita no Omie

**Tipo:** HITL no pré-requisito, depois AFK · **Depende de:** 24, 28 · **Origem:** conversa de 26/12/2026 ([ADR-0009](../adr/0009-conciliacao-bancaria-no-hub.md)), a partir da tela de conciliação do finora

## Contexto
A conciliação bancária passa a ser feita no Hub (ADR-0009). O Hub lê o extrato de cada conta corrente no Omie, sugere o par de cada linha entre as contas do Hub e, ao conciliar, marca a linha como conciliada no Omie.

## Pré-requisito
**O extrato entra no Omie pela integração bancária do próprio Omie** (decisão do Yuri, 26/12/2026). O financeiro liga a integração no Omie, conta por conta, com os bancos da Filial e da Matriz. Isso é feito no Omie, por quem tem acesso aos bancos, e não pelo Hub.

Com a integração ligada, conferir num caso real:
- se as linhas importadas e ainda sem par aparecem no `ListarExtrato`;
- como o código do movimento no extrato se relaciona com o código que `ConciliarLancCC` recebe.

## O que construir
- **Leitura:** extrato por conta corrente (`financas/extrato`, `ListarExtrato`), guardado bruto antes de normalizar, de forma idempotente. A conciliação já feita no Omie também é lida (data da conciliação).
- **Sugestão de par:** cada linha do extrato procura a conta do Hub com o mesmo valor e data próxima, e o fornecedor ou cliente parecido com o histórico do banco. A regra fica num módulo puro e testado.
- **Tela, no layout do finora:**
  - escolha da conta corrente;
  - quatro números no topo: saldo no extrato, saldo no sistema, diferença e percentual conciliado;
  - abas Pendentes, Conciliados e Ignorados;
  - cada pendente num cartão, com a sugestão de par ao lado e as ações Conciliar, Buscar conta e Ignorar;
  - "Aceitar sugestões" concilia de uma vez as linhas com sugestão segura.
- **Linha sem par:** fica pendente. O Hub não cria conta a partir do extrato.
- **Escrita no Omie:** conciliar chama `ConciliarLancCC` e desfazer chama `DesconciliarLancCC`. Tudo atrás da chave do envio, pela fila idempotente, com auditoria.
- **Menu:** "Conciliação" com o número de pendentes.

## Feito antes da integração (29/12/2026)
Decidido com o usuário em 29/12/2026: construir tudo o que não depende do extrato real, ligado ao banco de verdade, sem dado inventado, e deixar a escrita no Omie para depois do caso real.
- **Regra da sugestão** em `src/conciliacao/sugerir-par.ts`, com testes: mesmo valor em centavos e mesmo sentido, até 5 dias de distância; ganha o nome do cliente ou fornecedor no histórico do banco, depois a data mais próxima; cada conta serve a uma linha só. "Sugestão certa" (aceita em lote): nome no histórico, ou única conta do valor a até 2 dias.
- **Banco** (`20261229170000_conciliacao_bancaria.sql`): `extrato_leituras` (bruto), `extrato_linhas` (idempotente por app, conta corrente e código do Omie), `conciliacoes` (conciliada ou ignorada com motivo; uma conta por linha) e `conta_corrente_do_prodoctor` (vazia). Funções `gravar_extrato`, `candidatas_da_conciliacao`, `conciliar_linha`, `conciliar_linhas`, `ignorar_linha` e `desfazer_conciliacao`, só para o servidor e com auditoria. O banco confere de novo valor, sentido e conta já usada. Se o valor de uma linha conciliada mudar numa nova leitura, a conciliação é desfeita e auditada.
- **Leitor** em `src/conectores/omie/extrato.ts`, pela documentação, testado com um retorno de exemplo. Nenhuma rota ou agendamento chama o leitor ainda.
- **Tela** `/conciliacao`, no menu Controle: escolha da conta corrente, mês no controle comum, quatro números (saldo no extrato, conciliado, falta conciliar e percentual), abas Pendentes, Conciliados e Ignorados, cartões com a sugestão, Conciliar, Outra conta, Ignorar, Desfazer e "Aceitar sugestões certas". Ver segue `ver_contas`; agir pede a permissão nova `conciliar` (admin e financeiro). Sem extrato, a tela diz que ele chega com a integração ligada.

Diferenças do plano, a decidir depois:
- "Saldo no sistema" e "diferença" viraram "conciliado" e "falta conciliar": o Hub não tem saldo de banco próprio.
- O número de pendentes no menu ficou para depois.
- Uma linha concilia com uma conta só. Um débito que paga várias contas juntas fica pendente por enquanto.
- `conta_corrente_do_prodoctor` liga cada conta corrente do Omie à "conta" do ProDoctor (ex.: Banco do Brasil, Unicred (Matriz)) para filtrar os candidatos. Está vazia até o financeiro confirmar a ligação.

## Importar OFX/CSV (31/12/2026)
Pedido do usuário em 31/12/2026: importar o extrato nos bancos que não são Omie.CASH ([ADR-0009](../adr/0009-conciliacao-bancaria-no-hub.md)).
- **Tela:** "Importar extrato" em `/conciliacao`, para quem tem `conciliar`, só em conta fora da Omie.CASH. Escolher o arquivo mostra o período, as entradas e saídas novas e o que não entra; gravar é o segundo passo. Avisa se o número da conta é outro ou se não há nenhuma saída. "Desfazer importação" tira a última, se nenhuma linha dela foi resolvida.
- **Leitura** (`src/conciliacao/ler-arquivo.ts`): lançamento ilegível recusa o arquivo inteiro, com o lugar. Linhas de saldo e datas futuras ficam de fora.
- **Sem repetir:** cada linha tem uma chave do arquivo; além dela, data e valor reconhecem a mesma linha vinda em outro formato.
- **Sem dado de paciente** (`src/conciliacao/proteger-historico.ts`): só as palavras do banco e das operadoras ficam nas entradas. Uma empresa sem CNPJ, LTDA ou EIRELI no histórico também perde o nome.
- **Banco** (`20261231180000_importar_extrato_do_banco.sql`): `importar_extrato` e `desfazer_importacao`, com auditoria; RLS forçado nas quatro tabelas da conciliação, que faltava. Teste em `supabase/tests/importar_extrato.sql`, que passou num Postgres local com as tabelas vizinhas simuladas.
- **Aplicada em 31/12/2026:** migration em produção, advisor de segurança sem alerta novo e teste de isolamento passando (174), agora com as tabelas e funções da conciliação.
- **Falta:** conferir a tela no navegador, a 1400 px e a 390 px, o que não foi feito antes de publicar, e importar um arquivo real de cada banco.
- **Ao ligar a leitura do Omie:** `gravar_extrato` precisa recusar a conta que já tem arquivo importado, e a escrita no Omie precisa pular as linhas de `fonte = 'arquivo'`.

## Falta, com a integração ligada
1. Ler um mês real de uma conta e confirmar as duas dúvidas do pré-requisito e o sinal do valor (`extrato.ts` explica o que foi suposto).
2. Ligar a leitura: rota ou rotina que chama `lerExtratoDaConta` com `repositorioDoExtratoNoPostgres`.
3. Ligar a escrita: `ConciliarLancCC` e `DesconciliarLancCC` pela fila, marcando `conciliacoes.no_omie`.

## Ideia para depois: IA nas linhas sem sugestão (29/12/2026)
Conversado com o usuário em 29/12/2026. Decidir depois de ler o extrato real e medir quantas linhas a regra deixa sem sugestão: se forem poucas, a IA não compensa.
- **Papel:** a IA sugere, não concilia. A pessoa confirma e o banco confere o valor de novo, como hoje. A regra de valor, data e nome continua sendo o primeiro passo, porque é exata, testada e não tem custo por linha.
- **Onde ajudaria:** histórico do banco difícil de ler (ex.: "DEB AUT 0034 CIA ENERG"); um débito que paga várias contas juntas (propor a combinação que soma o valor); tarifa, transferência entre contas da clínica e aplicação (sugerir "ignorar" já com o motivo).
- **Como seria:** um botão "Pedir sugestão à IA" nas linhas pendentes.
- **Bloqueio de LGPD:** o histórico de PIX recebido costuma trazer nome e às vezes CPF de quem pagou, muitas vezes paciente. O ADR-0007 proíbe mandar dado de paciente ao provedor e diz que o assistente só lê. Antes de construir: ADR novo decidindo o que vai ao provedor (ex.: só saídas e fornecedores, com nome e documento de pessoa física mascarados) e se o assistente pode propor ações.
- **Simples, cabe no ADR-0007 sem mudança:** uma ferramenta de leitura no assistente para responder "quantas pendências tenho na conciliação?" e apontar a tela.

## Critérios de aceite
- [ ] Num mês real, a soma das linhas do extrato bate com o saldo do Omie de cada conta corrente.
- [ ] Conciliar no Hub marca a linha como conciliada no Omie, e desfazer desmarca. Repetir a chamada não duplica nada.
- [x] Linha sem par fica pendente e não cria conta.
- [x] A regra da sugestão tem testes com fixtures anonimizadas.
- [x] O advisor de segurança do Supabase não aponta nada novo depois da migration (29/12/2026: só o aviso de tabela sem policy, que é o padrão do projeto).
