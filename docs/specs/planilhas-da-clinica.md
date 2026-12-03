# Planilhas e relatórios que a clínica usa hoje

**Origem:** conversa de 03/12/2026. Uma funcionária da Gastrocenter mandou os arquivos que o financeiro usa no dia a dia. Este documento guarda **só a estrutura** deles (abas, colunas, fórmulas) e o que eles decidem para o Hub. Nenhum dado foi copiado para o repositório: os arquivos têm nome de paciente no histórico e no fornecedor das taxas de cartão e das contas a receber (LGPD, ADR-0005).

## Os arquivos

| Arquivo | O que é | Serve para |
|---|---|---|
| Conciliação Bancária 2026 – **Matriz** e **Filial** (xlsx) | O controle financeiro de verdade da clínica. Abas: `PGR e REC` (todo pagamento e recebimento quitado), `Saldo Contas` (saldo diário por conta), `PLANO` (plano de contas gerencial), `DRE` e um resumo dinâmico. | DRE (33), fluxo e saldo (32, 40), conciliação (28), plano do Omie (23, 25) |
| Repasses – Relatório Excel (xlsx) | O fechamento mensal do repasse por médico, uma aba por ano e por mês, mais "Resumo para Amanda" e "Média". | Repasse (37) |
| Relatório REPASSE SINTÉTICO PARA O MÉDICO (3 CSV, ProDoctor) | Faturas por convênio e médico: fatura, criação, fechamento, envio, valor repassado. | Repasse (37), convênios (36) |
| Relatório AGRUPADO POR GRUPO COM DATA DE VENCIMENTO (6 CSV, ProDoctor) | Contas a pagar, a receber, pagas e recebidas de um período. | Modelo do "Exportar" de contas (30) |
| Omie – Clientes e Fornecedores (xlsx) | O modelo oficial de importação do Omie (versão 1.5.17), já com 133 cadastros preenchidos. | Preparar Omie (23) e cadastros no Omie (25) |

## O que eles decidem

### D1 — DRE (issue 33)
- **Regime de caixa.** A tabela dinâmica que alimenta a aba DRE agrupa pela coluna "Mês Caixa" (mês da quitação), não pelo vencimento.
- **Linhas, nesta ordem** (Matriz; a Filial é igual, com as receitas da Sabin):
  1. Receita operacional total (por item do plano: consultas, endoscopia, colonoscopia…)
  2. Receitas não operacionais
  3. Custos variáveis (materiais e medicamentos, frete, **repasse de honorários médicos**, repasse Sabin, repasse e mat/med de TNI)
  4. Despesas variáveis (impostos sobre a venda, ISSQN, taxa de cartão, repasse solicitantes, deflator Unimed…)
  5. **Margem de contribuição** = 1 − 3 − 4 (e o percentual sobre 1)
  6. Despesas totais = administrativas + pessoal + comerciais + financeiras + manutenção dos exames + manutenção do imobilizado + tributárias e taxas
  7. **Resultado antes do investimento** = 1 + 2 − 3 − 4 − 6
  8. Investimento → **Resultado após o investimento**
  9. Retirada (pró-labore e distribuição de lucros) → **Resultado após a retirada**
  10. Indicadores: lucro médio (3 meses) antes e depois do investimento, e a margem, com o aviso da própria planilha de que ela "não é confiável", porque a receita não tem o que os médicos recebem direto.
- **Transferência** entre contas fica fora (grupo próprio, como no Hub).
- **Repasse médico é custo variável**, não abaixo da linha.

### D2 — Plano de contas gerencial
- A aba `PLANO` tem 121 itens em 16 grupos (Nível 1), com código (`4.3.2`), nome do item (Nível 2) e grupo. Todo lançamento da planilha usa um item dele.
- Os itens do plano financeiro do ProDoctor são os mesmos nomes, com variações de grafia ("Receitas Colonoscopia" × "RECEITAS SOBRE COLONOSCOPIA", "Agência de Marketing" × "AGÊNCIA DE PROPAGANDA").
- **As categorias do Hub (issue 11) não são as linhas do DRE.** A categoria "Imposto" do Hub, por exemplo, junta itens que no DRE estão em despesas variáveis (PIS/COFINS, ISSQN) e em tributárias (IPTU). O DRE precisa de uma ligação própria, de item para grupo do plano gerencial, que nasce da aba `PLANO` e se revisa no Hub.

### D3 — Histórico
- O financeiro do ProDoctor só tem volume **a partir de outubro de 2026**. Antes, o que existe no ProDoctor é a "Transição de sistema", e o controle era a planilha.
- Para o DRE, o fluxo e as contas correntes mostrarem janeiro a setembro de 2026, o histórico teria de vir da aba `PGR e REC`. Ver a dúvida Q2.

### D4 — Saldo das contas
- A aba `Saldo Contas` tem o saldo dia a dia de cada conta: cofre externo, cofre da matriz, Unicred matriz, Unicred capital, Banco do Brasil, Caixa e Bradesco, com saldo inicial e um total com e sem a conta capital.
- As contas da planilha não têm os mesmos nomes das 10 contas do ProDoctor ("UNICRED MATRIZ" × "Unicred (Matriz)", "COFRE MATRIZ" × "Conta Caixa (Matriz)").

### D5 — Repasse (issue 37)
- O fechamento mensal de cada médico é feito à mão: **repasse do ProDoctor (Matriz) + repasse manual ou complementar (Matriz) + repasse do ProDoctor (Filial) + repasse manual (Filial) − valor negativo − despesas Equipedoc = total a repassar**.
- As despesas Equipedoc são um valor fixo por médico no mês, igual para todos (o rateio de um custo do grupo).
- A planilha guarda a **data em que o repasse foi feito**, e o resumo, se o relatório foi **emitido** e **enviado** ao médico. É isso que falta ao Hub para dizer "pago": o ProDoctor não liga a conta ao lote (issue 37).
- A aba "Média" tira a média dos últimos três meses por médico, arredondada para cima.

### D6 — Cadastros do Omie (issues 23 e 25)
- O modelo oficial tem o cabeçalho na linha 5 e os dados a partir da linha 6, colunas B a BJ. Os 133 cadastros já preenchidos seguem uma convenção:
  - **código de integração:** `M###` para médico, `F###` para fornecedor e `E###` para funcionário;
  - **tags:** Stella, Sabin, Médico, Equipe Doc, Funcionário, TNI e Estágio;
  - **observação:** começa com "Categoria: …".
- Ainda não tem nenhum cliente (convênio).

## Modelos de exportação
Toda planilha que o Hub gerar para substituir uma destas segue o layout dela, para a equipe não mudar de hábito:

| Exportação do Hub | Modelo |
|---|---|
| Contas a pagar e a receber (30), lançamentos dos relatórios (34) | Relatório AGRUPADO POR GRUPO do ProDoctor: `codigo_localprodoctor; localprodoctor; tipo_de_contas; grupo_receitas_despesas; data_vencimento; historico; fornecedor_credor; forma_de_efetivacao; cheque; banco; valor; numerodocumento`, com o valor a pagar negativo. Sem paciente: o fornecedor de tipo Paciente sai como "Paciente" e o histórico não vai. |
| DRE (33) | Aba `DRE`: uma linha por grupo e por item, uma coluna por mês, com as linhas de total na mesma ordem. |
| Fluxo de caixa e contas correntes (32, 40) | Aba `PGR e REC` para os movimentos (vencimento, quitação, valor pago, valor recebido, conta, plano de contas, unidade, mês caixa, mês vencimento, grupo) e aba `Saldo Contas` para o saldo por conta e dia. |
| Fechamento do repasse (37) | Aba mensal da planilha de repasses e o "Resumo para Amanda". |
| Fornecedores, médicos e funcionários para o Omie (23) | O modelo oficial do Omie em xlsx, com a convenção de código, tags e observação da D6. |

## Decisões do usuário (03/12/2026)
- **Q1 — DRE por unidade**, como o resto do Hub: abas Stella Central, Albert Sabin e Todas, pelo sufixo do item do plano. Não é o mesmo corte do DRE da Matriz e da Filial da planilha.
- **Q2 — Sem histórico.** O DRE, o fluxo e as contas correntes começam em outubro de 2026, quando o financeiro passou para o ProDoctor. A planilha não é importada.
- **Q3 — Repasse só do ProDoctor.** O fechamento (manual, complementar, negativo, Equipedoc, data realizada, emitido e enviado) continua na planilha até o repasse ir para o Omie (issue 27).
- **Q4 — Saldo espera o Omie** (issue 24). Nada de saldo digitado à mão.

O plano gerencial (código, item e grupo, sem dado pessoal) está em [plano-gerencial.csv](plano-gerencial.csv), para a issue 33.
