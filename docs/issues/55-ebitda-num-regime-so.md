# 55 — EBITDA gerencial num regime só

Status: needs-info

**Tipo:** HITL na regra, depois AFK · **Depende de:** 50 · **Origem:** auditoria do Dashboard, 23/12/2026

## Problema
O EBITDA gerencial de hoje (`ebitda` em `src/dominio/indicadores-financeiros.ts`) é o **faturamento líquido do mês por competência** menos as **contas pagas no mês por caixa**. As contas pagas incluem o repasse pago, que em geral é da produção de meses anteriores. A margem líquida (EBITDA ÷ líquido) herda a mistura.

Num mês em que a clínica paga o repasse de dois meses, o EBITDA cai sem que a operação tenha piorado; num mês sem repasse pago, ele sobe.

## O que já está feito
- O Dashboard não usa o EBITDA no topo: o cartão "Resultado do mês" é o resultado realizado (caixa), como no glossário (decisão do Yuri, 23/12/2026).
- O EBITDA continua nos indicadores gerenciais, por último na lista e com um aviso de que a conta está em revisão.

## Perguntas para o financeiro
1. O EBITDA deve ser **todo por caixa** (recebido operacional − custos e despesas pagos, a mesma base do DRE gerencial) ou **todo por competência** (líquido − repasse devido do mês − despesas do mês)? A competência depende da issue 50.
2. Quais categorias do plano são depreciação, juros e tributos (para o "EBITDA" ser de fato antes deles)? Hoje nenhuma está classificada.
3. A margem líquida segue a mesma base que o EBITDA escolhido?

## Critérios de aceite
- A fórmula escolhida está no glossário e em `PREMISSAS`, com fonte e data.
- O teste de `montarIndicadores` cobre o mês com repasse de dois meses pago de uma vez.
- O aviso de revisão sai do indicador.
