# 50 — DRE por caixa e por competência

Status: ready-for-human

**Tipo:** HITL nas regras, depois AFK · **Depende de:** 33, 44 · **Origem:** reunião de 14/12/2026

> **Onde aparece (16/12/2026):** o botão Caixa × Competência fica no DRE e também no Dashboard ([issue 54](54-dashboard-unificado.md)), que é a tela de análise. O modo caixa continua sendo o padrão.

## Já decidido na reunião
- Um botão no DRE alterna entre **caixa** e **competência**. Caixa é o que o DRE já faz: a data em que foi pago ou recebido.
- **Receita e repasse:** data do atendimento, mesmo que o médico seja pago meses depois.
- **Pacote pré-pago:** no caixa, o valor cheio no pagamento; na competência, a cada sessão feita.
- **Material miúdo:** sem rateio por consulta.

## O que os dados do Hub mostram (lidos em 14/12/2026)
1. **A sessão do pacote chega com valor zero.** Em out/2026, as aplicações de tirzepatida vieram com R$ 0,00, e o valor inteiro veio na linha do protocolo ("4 doses"). O abatimento por sessão, citado na reunião, não está na exportação. O Hub também não liga a sessão ao pacote, porque não guarda paciente (ADR-0005).
2. **O repasse demora a fechar.** Dos 2.670 procedimentos de out/2026, 365 têm repasse; dos 2.560 de nov/2026, nenhum. De dez/2025 a jul/2026, a cobertura fica entre 44% e 48%: parte dos procedimentos nunca gera repasse. A maior parte do valor fecha em até 3 meses.
3. **Nem toda a produção é receita da clínica.** Nos convênios "Pagto Direto para o Médico" são R$ 74 mil de produção em out/2026. Na Unimed, o honorário vai direto ao médico (issue 44): em todo o histórico do Hub, R$ 2,27 milhões para os médicos e R$ 99 mil para a clínica.
4. **O Hub não tem a data de emissão da nota.** Tem a inclusão, o vencimento e a efetivação da conta.

## Decisões que faltam

| # | Pergunta | Proposta |
|---|---|---|
| 1 | Como reconhecer a receita de cada sessão do pacote? | Ver com a Sabrina se outro relatório do ProDoctor traz o abatimento. Se não, dividir o valor do protocolo pelo número de doses. |
| 2 | O que mostrar do repasse que ainda não fechou? | Marcar o mês como parcial e mostrar quantos procedimentos estão sem repasse. Não estimar. |
| 3 | O que o médico recebe direto entra na receita? | Não. A receita é só a parte da clínica, como já avisa a planilha do DRE. |
| 4 | Qual é a data das despesas avulsas? | O resumo da reunião diz inclusão ou nota; na gravação, foi dito "data de compra, de pagamento". Usar a inclusão. |

## Critérios de aceite
- [ ] O modo caixa não muda nenhum número do DRE de hoje.
- [ ] O repasse entra no mês do atendimento, mesmo num lote com vários meses.
- [ ] Nenhum procedimento aparece duas vezes (na venda do pacote e na sessão).
- [ ] Mês com repasse em aberto aparece como parcial, com a quantidade.
- [ ] Um mês já fechado conferido com a Sabrina.

## Resultado 2026-12-23 — competência no DRE (pedido do Yuri)
Decisões tomadas com o Yuri em 23/12/2026, depois de ler os dados:

| # | Pergunta | Decisão |
|---|---|---|
| 1 | Sessão do pacote | O pacote fica inteiro no mês do protocolo, com aviso. Não se divide pelas doses. Volta à pauta se a Sabrina achar o abatimento por sessão. |
| 2 | Repasse que não fechou | Mês parcial, sem estimar: o DRE mostra quantos procedimentos ainda estão sem repasse. |
| 3 | O que o médico recebe direto | Ainda sem resposta. O "Pagto Direto para o Médico" fica fora da receita, com aviso. Na Unimed, a produção já é só a parte da clínica (confirmado): ela entra inteira, e o repasse da Unimed fica fora. |
| 4 | Data das despesas avulsas | Data de inclusão. Vale também para "Repasse Insumos e Honorários Unidade Sabin", "Repasse Terapia Nutricional Injetável" e "Repasse Solicitantes", que são contas comuns. |
| 5 | Receita por linha do DRE | A produção não diz a linha de cada procedimento: a receita operacional sai numa linha só ("Receita da produção"). A abertura por linha precisa de um de-para, fica para depois. |

O que mais saiu dos dados:
- A transferência entre unidades (Stella paga à Sabin colonoscopias e endoscopias, uns R$ 164 mil por mês): ver "Conferência com a planilha da Sabin", abaixo. Na competência ela saiu.
- Pagamentos de prefeitura não estão na produção: ficam pelas contas.
- Nos convênios em que a clínica paga o médico, uns 75% dos procedimentos geram repasse nos meses fechados. Por isso "parcial" é o mês a menos de três meses de hoje com procedimento sem repasse, e não "todo procedimento sem repasse".
- Suspeita, ainda não conferida: `resumo_do_convenio` tira da produção da Unimed o honorário médico, que não está na produção. A margem por convênio da Unimed pode estar subestimada. Vale uma issue própria.

Feito:
- Banco: `dre_por_competencia` (mesmas colunas de `dre_do_periodo`) e `producao_sem_repasse`, só para o servidor (migration `20261223144301_dre_por_competencia`).
- Tela do DRE: botão Caixa × Competência (`?regime=competencia`), aviso de mês parcial, notas do regime; a exportação respeita o regime. Na competência os valores não abrem as contas (o detalhe é por data de pagamento).
- Regras novas em `docs/convenios/unimed.md`, `injetaveis.md` e `particular.md`.

## Conferência com a planilha da Sabin (23/12/2026)
O Yuri mandou o DRE de caixa da Sabin na planilha da clínica.
- Setembro não se compara: o Hub só tem os recebimentos da transição (R$ 58.777,11, nenhuma despesa); o DRE começa em outubro.
- Outubro: o Hub dava R$ 353.659,94 de receita operacional; a planilha, R$ 239.101,71. Os R$ 114,5 mil a mais eram convênios da Sabin pagos em contas da Stella (Unicred Matriz, Banco do Brasil, Bradesco, Caixa Econômica), que a Sabin só recebe no repasse do dia 20: o dinheiro contava duas vezes.
- Regra confirmada pelo Yuri: os convênios da Sabin, exceto o CEDPlan, pagam na Stella Central, que repassa à Sabin no dia 20 do mês seguinte; a filial paga os médicos da Sabin.
- Feito (migration `20261223180929_dre_unidade_pela_conta`): `contas_do_dre_por_unidade` decide a unidade de cada conta no DRE. Recebimento de convênio da Sabin em conta que não é da Filial vai para a Stella. O repasse entre unidades (recebimento da Sabin vindo da "Gastrocenter Stella" na receita operacional, e o "Repasse Insumos e Honorários Unidade Sabin") entra nas abas Sabin e Stella e sai da aba Todas no caixa; na competência sai de todas as abas. Os outros acertos entre as unidades (INSS, FGTS, software) são rateio de despesa e ficam pelo plano de contas.
- Depois: a receita operacional da Sabin em outubro ficou em R$ 227.438,62. A diferença para a planilha é a transição de sistema, R$ 11.662,98 de pacientes na Unicred (Filial), que o Hub deixa fora de propósito e a planilha conta (fica R$ 0,11). O resultado da aba Todas não mudou (out R$ 54.681,48, nov R$ 159.639,53); a receita e o custo dela caíram o valor do repasse (out R$ 169.010,73, nov R$ 159.271,67).
- As despesas da Sabin têm diferenças pequenas com a planilha (pessoal, administrativas, mat/med, lanches). A regra da conta bancária não as fecha; ficam para conferir com a Sabrina.
- Só o DRE (e o que lê dele, como os indicadores do Dashboard) usa a regra nova. O resto do painel por unidade continua pela unidade do plano de contas.

## Botão no Dashboard (23/12/2026)
- O cabeçalho do Dashboard ganhou Caixa × Competência (`?regime=competencia`, mesmo parâmetro do DRE), para quem vê contas. Caixa continua o padrão.
- Na competência mudam três números: o resultado do mês (o resultado antes do investimento do DRE por competência), a margem de contribuição e o ponto de equilíbrio (com a tendência). Mês parcial ganha o aviso com a quantidade de procedimentos sem repasse.
- Não mudam: o faturamento (já é competência), entradas e saídas, despesas por categoria e posição financeira (caixa por natureza). Cada número continua com o selo do regime.
- Os links para o DRE levam o regime. O assistente continua no caixa.

Falta:
- Um mês fechado conferido com a Sabrina (critério de aceite).
- A resposta sobre o "Pagto Direto para o Médico".
