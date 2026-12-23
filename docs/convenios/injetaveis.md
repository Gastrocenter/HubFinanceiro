# Injetáveis (particular)

Última revisão: 16/12/2026

## Cadastros no ProDoctor

| ID no Hub | Nome no ProDoctor | Unidade | Procedimentos | Período | Repasse |
|---|---|---|---|---|---|
| 45 | Injetáveis - Particular (Cartão de Crédito) | Stella Central | 787 | mai/2026 a dez/2026 | parte do médico |
| 48 | Injetáveis - Particular (PIX) | Stella Central | 496 | mar/2026 a dez/2026 | parte do médico |
| 47 | Injetáveis - Particular (Dinheiro) | Stella Central | 25 | set/2026 a dez/2026 | nenhum |
| 46 | Injetáveis - Particular (Cartão de Débito) | Stella Central | 7 | jul/2026 a nov/2026 | nenhum |

Procedimentos desde dez/2025. "Repasse": como o `valorRepassado` do ProDoctor vem nesse cadastro.

## Regras confirmadas

- **Pacote pré-pago.** No caixa, o valor cheio entra no pagamento. Na competência, entra a cada sessão feita. Fonte: reunião de 14/12/2026 ([issue 50](../issues/50-dre-caixa-e-competencia.md)).
- **No plano gerencial,** a receita é "Receitas sobre terapia nutricional injetável" (1.2.7, receita não operacional), o repasse é o 2.1.5 e o custo de material e medicamento, o 2.1.6. Fonte: [plano-gerencial.csv](../specs/plano-gerencial.csv).
- **Até haver o valor por sessão, a competência põe o pacote inteiro no mês do protocolo,** com aviso na tela. Não se divide pelo número de doses. Fonte: Yuri, 23/12/2026 ([issue 50](../issues/50-dre-caixa-e-competencia.md)).

## O que os dados mostram (lido em 16/12/2026)

São fatos, não regras: confirme com o financeiro antes de transformar em regra.

- Os quatro cadastros têm um profissional só e começaram entre mar/2026 e set/2026.
- 974 dos 1.315 procedimentos vêm com valor zero: são as sessões. O valor inteiro vem na linha do protocolo (por exemplo, "4 doses").
- A unidade foi apagada em 09/12/2026; os cadastros estão sem unidade.
- Quase não há repasse no ProDoctor (5 linhas).

## Perguntas em aberto

- [ ] Algum relatório do ProDoctor traz o abatimento por sessão? (perguntar à Sabrina). Enquanto não houver, o pacote fica no mês do protocolo (regra acima).
- [ ] A que unidade pertencem os injetáveis?
- [ ] Como é pago o profissional que aplica? O ProDoctor quase não tem repasse para ele.

## Histórico

- 16/12/2026 — documento criado com os dados do Hub.
- 23/12/2026 — na competência, o pacote fica inteiro no mês do protocolo (issue 50).
