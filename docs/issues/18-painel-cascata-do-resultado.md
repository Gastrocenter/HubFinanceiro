# 18 — Painel: cascata do resultado

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 16 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
Um gráfico de cascata do mês, por aba:

entradas → − cada categoria de despesa (Imposto, Pessoal, Repasse de honorário médico, Insumos, …) → **= resultado operacional** → − Investimento → − Retirada → **= sobra de caixa**.

- Usa as categorias da issue 11 e as exclusões da issue 16 (Transferência, raiz 0, Transição de sistema).
- "Sem categoria" aparece como um degrau próprio.
- Categorias pequenas podem ser agrupadas em "Outras" a partir de um corte fixo, sem esconder "Sem categoria".
- Passar o mouse mostra o valor exato, e clicar num degrau abre Contas a pagar filtrada pela categoria.

## Critérios de aceite
- [ ] Cálculo puro dos degraus da cascata, testado: o último degrau é igual a entradas − todas as saídas consideradas.
- [ ] O resultado operacional da cascata é igual ao resultado realizado da issue 16.
- [ ] Legível no celular, com rolagem horizontal se for preciso.
