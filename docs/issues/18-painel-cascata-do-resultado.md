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
- [x] Cálculo puro dos degraus da cascata, testado: o último degrau é igual a entradas − todas as saídas consideradas.
- [x] O resultado operacional da cascata é igual ao resultado realizado da issue 16.
- [ ] Legível no celular, com rolagem horizontal se for preciso.

## Comments

**Implementação (01/12/2026).**
- `montarCascata` (`src/contas/cascata.ts`, pura e testada) faz o caminho: entradas (o recebido operacional) → − cada categoria de despesa paga, da maior para a menor → "Outras" (as abaixo de R$ 5.000, `CORTE_DE_OUTRAS`; "Sem categoria" nunca entra) → = resultado operacional → − Investimento → − Retirada → = sobra de caixa.
- Investimento e Retirada entram líquidos (pago − recebido na categoria).
- O resultado operacional usa a mesma base do realizado da issue 16 (recebido − pago, com as mesmas exclusões, lidas de `contas_do_resultado`).
- O gráfico usa barras de faixa do Recharts e rola na horizontal no celular. Embaixo, um rótulo por degrau, com o valor à vista.
- Cada degrau de saída é um link para Contas a pagar filtrada pelas categorias dele ("Outras" leva todas as que junta).
- O degrau de entradas não tem link: a tela de contas a receber não tira transferências nem a transição de sistema, e o total não bateria.

**Em aberto.** Não verificado no navegador nem no celular (o Hub exige login).
- Investimento e Retirada entram líquidos (pago − recebido na categoria), mas o clique abre Contas a pagar, que mostra só o pago. Se houver conta a receber nessas categorias, os dois totais diferem.
