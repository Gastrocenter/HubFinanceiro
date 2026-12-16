# Plano depois da reunião de 14/12/2026

A ordem de trabalho que saiu da reunião de amostra e do estado do Hub em 16/12/2026. Cada tarefa diz o porquê, de que depende e quando está pronta. As decisões da reunião de quinta (17/12) destravam as fases marcadas. O detalhe de cada tarefa fica na issue citada.

## Já feito
| Tarefa | Onde |
|---|---|
| Planos pagos da Vercel e do Supabase | Contratados pela gestão. |
| Lentidão no envio ao Omie | Era o banco, não o plano. Corrigida e conferida em produção ([issue 48](issues/48-envio-ao-omie-preso-em-lendo-a-fila.md)). |
| Débito quando o desconto da Unimed passa do repasse | [Issue 44](issues/44-desconto-da-unimed-no-repasse.md), conferida com o financeiro. |
| Médico da EquipeDoc com o CNPJ dela; repasse aceita CPF | Issues [46](issues/46-equipedoc-recebe-o-repasse.md) e [47](issues/47-repasse-aceita-cpf.md). |
| Extrato por procedimento no repasse | [Issue 49](issues/49-extrato-por-procedimento-no-repasse.md). Falta conferir na tela. |
| Status de pagamento voltando do Omie | Webhook e baixa já existem (issues 24 e 28). Falta o comprovante (fase 3). |
| O que o ProDoctor entrega para o DRE | Lido e registrado na [issue 50](issues/50-dre-caixa-e-competencia.md) e em [docs/convenios](convenios/README.md). |

---

## Fase 0 — Quinta-feira, 17/12
Decidir por escrito (ata curta ou ADR):
1. **Papéis com nome:** quem cadastra, quem aprova no Hub, se há segundo nível ou alçada por valor, quem paga no Omie.
2. **O que vai ao Omie sem conferência** e o que para na fila. Repasse sempre para.
3. **EquipeDoc:** valor fixo atual do desconto, se é por médico e por mês, e se a EquipeDoc tem conta própria no Omie.
4. **Taxa administrativa:** o "imposto" de 18% a 22% do repasse no ProDoctor é ela?
5. **As quatro perguntas da issue 50:** valor por sessão do pacote, repasse em aberto, receita só da clínica e data das despesas.

**Pronto quando:** as respostas estão nas issues e em `docs/convenios/`.

---

## Fase 1 — Até 31/12/2026 (o corte do Omie é 01/01/2027)

### 1.1 Repasse no Omie pelo valor a pagar do mês, por médico
- **Por quê:** hoje o repasse iria lote a lote, e o desconto da Unimed não abateria. O médico receberia a mais. Nenhum repasse vai ao Omie antes disso.
- **Depende de:** nada; a regra do valor a pagar já existe ([issue 44](issues/44-desconto-da-unimed-no-repasse.md)).
- **Pronto quando:** cada médico tem um título por mês com o valor a pagar da tela de repasses, e o débito não vira título.

### 1.2 EquipeDoc com os dois lançamentos
- **O quê:** ao enviar o repasse de um médico da EquipeDoc, o Omie recebe a clínica pagando a EquipeDoc e a EquipeDoc pagando o médico, com o desconto fixo editável.
- **Depende de:** 1.1 e a resposta 3 de quinta.
- **Pronto quando:** um repasse da EquipeDoc gera os dois lançamentos certos, sem digitação.

### 1.3 Em paralelo
- **Conferir o extrato** com um médico de out/2026, inclusive um com desconto da Unimed.
- **Criar os acessos individuais** em Usuários, com perfil provisório; o perfil final vem na fase 4.
- **Ativar as contas do Omie e o Omie Cash**, incluindo a Stella Central (Raíssa e gestão).

---

## Fase 2 — DRE por caixa e por competência ([issue 50](issues/50-dre-caixa-e-competencia.md))

### 2.1 Datas por tipo de lançamento
- **O quê:** caixa é a data de pagamento ou recebimento, como já é hoje. Competência é a data do atendimento para receita e repasse, e a inclusão para despesas (se confirmado na quinta).
- **Pronto quando:** a regra está na issue 50, conferida com a Sabrina em lançamentos reais, inclusive retroativos.

### 2.2 Botão Caixa / Competência
- **Pronto quando:** o modo caixa não muda nenhum número de hoje, e os dois modos do mesmo mês se explicam linha a linha.

### 2.3 Repasse no mês do atendimento
- **O quê:** cada linha de repasse entra no mês do procedimento, mesmo num lote com vários meses. O ProDoctor já traz essa data.
- **Pronto quando:** um mês já fechado bate receita e repasse com os atendimentos dele, conferido com a Sabrina.

### 2.4 Pacote pré-pago
- **O quê:** no caixa, o valor cheio no pagamento; na competência, a cada sessão. Sem saldo por paciente: o Hub não guarda paciente (ADR-0005), e a sessão chega do ProDoctor com valor zero. Se nenhum relatório do ProDoctor trouxer o valor abatido, o valor do pacote é dividido pelo número de doses.
- **Pronto quando:** nenhum procedimento conta duas vezes (na venda e na sessão), e um pacote real fecha nos dois modos.

### 2.5 Mês com repasse em aberto
- **O quê:** o repasse leva meses para fechar. O mês aparece como parcial, com quantos procedimentos estão sem repasse, sem estimar.

---

## Fase 3 — Fila de aprovação, despesas e fornecedores
Começa depois do desenho de fluxo e alçadas da Raíssa e da Sabrina, revisado pelo Marcelo e pela Marcella.

### 3.1 Decisão registrada (ADR)
- O Hub passa a lançar contas e fornecedores. Hoje o ProDoctor é a única fonte (ADR-0003 e ADR-0006).

### 3.2 Estados de aprovação no lugar de "A enviar ao Omie"
- **O quê:** pendente → aprovado no Hub → enviado → pago no Omie → comprovante. Contas a pagar e a receber separadas.
- **Pronto quando:** nenhuma conta chega ao Omie sem passar por "aprovado", e o que é automático (Fase 0, item 2) segue sem clique.

### 3.3 Despesa lançada no Hub
- Aluguel, folha e compras avulsas, com categoria e unidade, entrando na mesma fila.

### 3.4 Fornecedor cadastrado no Hub
- Com Pix e dados bancários, aprovado por quem não o cadastrou, e criado no Omie.

### 3.5 Comprovante do Omie no Hub
- Quem aprova vê "pago em tal dia" e o comprovante sem abrir o Omie.

---

## Fase 4 — Permissões
- **O quê:** os perfis da matriz (cadastrar, aprovar, segundo nível, pagar), com alçada diferente para recorrentes e avulsos.
- **Depende de:** Fase 0 e Fase 3.
- **Pronto quando:** cada pessoa só faz o que o papel dela permite, e quem aprova não precisa do Omie.

---

## Fase 5 — Por último (precisa de mais informação)
- **Honorário × taxa administrativa × parte da clínica antes do repasse fechar.** O ProDoctor só dá essa separação quando o lote fecha. Antes disso, o Hub teria de calcular o repasse pelas tabelas de cada convênio (CBHPM), o que hoje não faz (ADR-0003). Depende das tabelas que a Sabrina vai validar.
- **Troca de médico solicitante** (endoscopia seguida de polipectomia): ver o que o ProDoctor registra; hoje é conferido nas planilhas da Amanda e da enfermagem.
- **Repasse da terapia nutricional injetável pelo Hub:** o ProDoctor quase não tem repasse dela ([injetáveis](convenios/injetaveis.md)).
- **Medicamento principal (GLP) ligado ao atendimento**, para estoque: ver se a exportação traz.

---

## Sequência
**Quinta (decisões) → repasse mensal e EquipeDoc no Omie até 31/12 → DRE caixa × competência → fila de aprovação, despesas e fornecedores → permissões → separação antes do repasse.**
