# 48 — "Enviar ao Omie" preso em "Lendo a fila…"

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 26, 28 · **Origem:** erro relatado pela gestão em 14/12/2026

## Problema
Ao enviar uma conta a pagar, a confirmação não saía de "Lendo a fila…". Nenhum título chegou ao Omie: `omie_envios` estava vazio.

## Causa 1: banco lento
- A leitura da fila levava 2,7 s com o banco livre. Com uma abertura do painel ao mesmo tempo, esperou 14,7 s e foi cancelada por tempo. Nos logs de produção de 14/12/2026, às 13:18, o painel também teve consultas canceladas.
- Cada leitura recalculava, em todas as contas, a unidade, a natureza e o item a partir do texto do plano. A fila do Omie fazia isso três vezes, e a confirmação lia a fila duas vezes.

## Causa 2, a principal: laço infinito na tabela
Reproduzida em produção no Firefox em 14/12/2026, com a causa 1 já corrigida. O servidor respondia certo em 2,7 s, mas a janela continuava em "Lendo a fila…".
- O efeito de `DataTable` que avisa a seleção dependia de `table`, e `useTable` (TanStack 9) devolve um objeto novo a cada render. Com `aoMudarSelecao={setEscolhidas}`, cada aviso gerava outro render, sem fim, mesmo com a tela parada.
- O laço não deixava o React terminar transições, e o `carregando` do `useTransition` ficava ligado, escondendo o resumo que já tinha chegado.

## Correção
- `DataTable` avisa só quando a seleção ou os dados mudam.
- A confirmação não usa mais transição: mostra o resumo quando ele chega, e só o da última abertura, para uma resposta atrasada não mandar os títulos de outra escolha.
- A confirmação a partir da tela de contas lê a fila uma vez (`lerFilaDasContas`).
- A conta guarda a unidade, a natureza e o item do plano em colunas geradas pelo banco (`natureza_da_conta`, `unidade_do_plano`, `natureza_do_plano`, `item_do_plano`). As regras não mudam. Quem mudar uma dessas funções recria a coluna na mesma migration.
- Se o banco demorar, a mensagem diz que nada foi enviado.

## Critérios de aceite
- [x] Os resultados das consultas são iguais antes e depois da migration.
- [x] Migration aplicada e advisor de segurança rodado.
- [ ] Em produção, a confirmação abre com o painel carregando ao mesmo tempo.

## Resultado (14/12/2026)
- Migration aplicada com `supabase db push`. Linhas e md5 de seis leituras (resultado, DRE, contas a pagar e a receber, repasses à mão e títulos do Omie) iguais antes e depois.
- `fila_do_omie()` no banco: de 1,12 s para 0,38 s. A confirmação, com as consultas do painel ao mesmo tempo: de 14,7 s e cancelada para 1,7 s.
- Advisor de segurança: só o aviso de proteção contra senhas vazadas do Auth, sem relação com a migration.
- Testes SQL: 10 de 12 com `TESTE_OK`. Os outros dois falham por dados criados no Hub, e não pela migration: `categorias` supõe o item "IRPF" sem categoria (ligado a "Imposto" em 09/12/2026), e `categorias-edicao` cria uma categoria de slug `servicos-de-terceiros`, que já existe. Falta atualizar os dois.

## Antes de enviar repasse
O corte dos dois apps é 01/01/2027. A partir daí o repasse entra na fila por médico e lote, sem abater o desconto da Unimed (issue 44) nem juntar o valor da EquipeDoc (issue 46). Resolver antes de enviar qualquer repasse.
