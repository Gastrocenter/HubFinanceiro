# 45 — Margem de contribuição e ponto de equilíbrio nos indicadores

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 33 · **Origem:** feedback do financeiro em 14/12/2026

## Decisões
- **Margem de contribuição** = receita operacional − custos variáveis − despesas variáveis, sobre a receita operacional. É a linha do DRE gerencial (caixa), lida de `lerDre`. Substitui a "Margem bruta", que só descontava o repasse.
- **Ponto de equilíbrio** = despesas totais do DRE ÷ percentual da margem. Sem investimento nem retirada.
- Antes de out/2026 não há DRE: os dois ficam vazios.

## Limite conhecido
O valor que a Stella passa à Sabin (R$ 169.010,73 em out/2026) ainda conta como receita de uma e custo da outra, e distorce os dois indicadores. Espera a resposta do financeiro sobre separar o repasse entre unidades.

## Critérios de aceite
- [x] Cálculo testado, com um arredondamento só, no total.
- [ ] Conferido na tela: o mesmo valor do DRE no mesmo mês e aba.
