# 49 — Extrato por procedimento no repasse

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 37, 44 · **Origem:** reunião de 14/12/2026

## O que faz
Em `/repasses`, clicar no valor a pagar de um profissional abre o extrato do mês: cada procedimento por lote, com valor bruto, imposto e repasse líquido. Em Todas, o rodapé vai do líquido do mês ao valor a pagar, com o débito anterior (issue 44).

## Decisões
- Usa `demonstrativo_de_repasse`, a mesma leitura do CSV. Tela e CSV saem de `montarExtrato`.
- Sem paciente (ADR-0005).

## Fora
- Coluna própria para a parte da clínica: o banco guarda `valor_repassado_clinica`, mas a função não a devolve. Precisa de migration.

## Critérios de aceite
- [x] O total do extrato é a soma dos títulos, com cada lote arredondado uma vez (`situacao.test.ts`).
- [ ] Conferido na tela com um médico de out/2026, inclusive um com desconto da Unimed.
