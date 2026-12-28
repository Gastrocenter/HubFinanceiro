# 58 — Categoria do Omie por app

Status: ready-for-human

**Tipo:** AFK + decisão da contabilidade · **Depende de:** 25 · **Origem:** levantamento de 28/12/2026, ao investigar por que Sabin não tem conta pronta (issue 57)

## O que foi encontrado (28/12/2026, só leitura)
- O app de Sabin tem só as 142 categorias que já vêm no Omie. O plano da clínica nunca foi importado nele.
- O app de Stella tem os três planos: STELLA, SABIN (grupos 1.07, 1.08 e 2.23 a 2.35) e TNI.
- O Hub guarda **um código por item, para os dois apps** (`categoria_omie_do_item`). Os 131 códigos ligados existem em Stella e nenhum em Sabin, por isso as contas de Sabin ficam com "Falta categoria do Omie".
- O aviso "itens sem categoria" em Cadastros → Omie não mostra isso: basta o código existir num dos apps.

## O risco
Importar só o plano de Sabin no app de Sabin, com o de-para de hoje, pode mandar conta para a categoria errada **sem bloquear**. Os planos não têm os mesmos itens. Se o Omie numerar como numerou em Stella, 24 itens caem noutro código: 1.05.85 é Colonoscopia em Stella e seria Consultas em Sabin. O bloqueio só confere se o código existe no app.

## O que construir
- O de-para passa a ser por app: natureza, item e app. Os 131 de hoje ficam em Stella.
- Em Sabin, o Hub sugere a ligação pelo nome do item, e uma pessoa confere antes de gravar.
- O contador de itens sem categoria passa a ser por app.
- **Ordem:** esta mudança entra antes de importar o plano em Sabin.

## A decidir
- Contabilidade: importar em Sabin só o plano de Sabin (`docs/planos-omie/omie-categorias-sabin.csv`). A importação é pela planilha do Painel do Contador, antes do primeiro lançamento com categoria (issue 23). A API também tem `IncluirGrupoCategoria` e `IncluirCategoria`.
- As contas da TNI vão hoje para as categorias "(STELLA)" quando o item existe nos dois planos, e não para as "(TNI)". Confirmar se é isso que a contabilidade quer.
