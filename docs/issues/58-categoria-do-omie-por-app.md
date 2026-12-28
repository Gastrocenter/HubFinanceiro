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

## Decidido (28/12/2026, com o usuário)
- A categoria passa a ser por app, como acima.
- A TNI fica no app da Stella.

## Critérios de aceite
- [x] O mesmo item vai para o código do app da conta; sem ligação naquele app, a conta fica bloqueada.
- [x] Categoria que só existe num app não é aceita no outro.
- [x] A sugestão ignora as categorias que já vêm no Omie e o nome repetido, e não troca ligação que já existe.
- [x] Migration aplicada, advisor rodado e isolamento do navegador conferido (28/12/2026).
- [x] Telas conferidas em produção (28/12/2026), sem a lista de sugestões, que só aparece com o plano importado.
- [x] Plano de Sabin criado no app dela (28/12/2026): 14 grupos e 119 categorias, conferidos um a um contra o arquivo.
- [ ] Plano de Sabin lido pelo Hub e ligado aos itens.

Testado num Postgres local com todas as migrations do repositório: nas funções `titulos_do_omie` e `prontidao_omie`, só mudou a leitura da ligação.

## A confirmar com a contabilidade
- **Como o plano entrou em Sabin (28/12/2026):** a planilha do Painel do Contador recusou, porque o app já tinha movimentos com categoria (transferência e pagamento de R$ 298,00). O agente de IA do Omie gravou, em lotes de até 18. Grupos 1.05, 1.06 e 2.10 a 2.21, com "(SABIN)" no nome; as categorias ficam sem o sufixo. O Omie numera de 99 para baixo.
- As categorias novas de Sabin estão **sem Conta do DRE** (o arquivo não trazia). Em Stella há categorias com essa conta preenchida. Só afeta o DRE do próprio Omie; decisão da contabilidade.
- No app da Stella, a conta da TNI cai na categoria "(STELLA)" quando o item existe nos dois planos, porque o Hub tira o sufixo da unidade do item. As categorias "(TNI)" ficam sem uso nesses itens.
