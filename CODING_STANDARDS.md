# Padrões de código — Hub Financeiro

Lido na revisão (`/code-review`). Cada regra é um julgamento que nenhum linter faz por nós; o mecânico fica em `npm run check`.

## Leitura de tabelas do Supabase

**Leitura que pode passar de 1000 linhas usa `lerTudo` com ordenação estável.** O PostgREST devolve no máximo 1000 linhas por consulta, sem avisar. Uma leitura cortada faz linhas existentes parecerem "novas" e cega a detecção de sumidos (L3).
- Certo: `lerTudo((de, ate) => db.from("recebiveis").select(...).eq(...).order("id").range(de, ate), "contexto")` — ver `src/lib/ler-tudo.ts` e `src/receita/normalizar.ts`.
- Sinal na revisão: `.from(<tabela que cresce>).select(...)` sem `.range(...)`, `.single()` ou `head: true`.

## Valores em dinheiro

**Coluna `numeric` volta do banco como texto (`coluna:coluna::text`) e soma no Postgres.** Como número JSON, o JavaScript perde casas além de ~15 dígitos: todo dia pareceria "alterado" e somas divergem (ADR-0004).
- Certo: `SELECT_RECEBIVEIS` em `src/receita/normalizar.ts`; totais por `resumo_receita` (SQL); exibição por `formatarReais`.
- Exceção: o total de um título é somado no TypeScript, por `somarValores` (`src/dominio/valor.ts`, BigInt exato), porque o arredondamento do título é regra pura e testada (`montarTitulos`, issue 07). Também em TS: funções puras e testadas do painel (`src/contas/`, `src/painel/`) que só combinam totais que o banco já somou, por `somarValores` e `negarValor`, quando a issue pede a regra testada (resultado, entradas × saídas, cascata, quadro de ações). E o resumo da confirmação do envio ao Omie (`resumoDoEnvio`, `src/omie/envio.ts`, issue 26), que soma por `somarValores` os títulos que a pessoa marcou; o valor de cada título já vem somado do banco. Total que o banco já dá pronto (por exemplo o pago do resultado) vem do banco, não de uma soma no componente. E o extrato do repasse (`montarExtrato`, `src/repasses/extrato.ts`, issue 49), que soma por `somarValores` as linhas de um médico no mês, por lote e por convênio, e calcula a taxa administrativa de cada linha por `negarValor`; o total continua sendo a soma dos lotes, como o título. E as telas de contas (22/12/2026): a fila de trabalho soma por `somarValores` as contas de cada estado no Omie (`somarPorEtapa`, `src/contas/fila-de-trabalho.ts`), porque o estado só existe em TS (`estadoDaContaNoOmie`); a barra de seleção e o "Aprovar selecionadas" somam as contas que a pessoa marcou. O valor de cada conta vem do banco. Nenhuma outra soma de dinheiro em TS.
- **Arredondar para centavos só em `arredondarParaCentavos`** (`src/dominio/formatar-reais.ts`), meio para cima, e só no total que vira título ou tela — nunca linha a linha.
- Sinal na revisão: `Number(...)`, `parseFloat`, `+` ou `toFixed` sobre valor de dinheiro; `numeric` selecionado sem `::text`.
  Exceção: a altura de uma barra de gráfico pode virar `Number` (centavos inteiros), porque só desenha; o texto do tooltip e dos rótulos sai da soma exata.
  Exceção: o `valor_documento` que vai à API do Omie é número JSON; sai só de `valorParaOmie` (`src/omie/envio.ts`), centavos exatos divididos por 100.

## Jobs da fila

**Trabalho derivado de um job (normalizar) roda no `aoConcluir` do `executarJob`, antes de concluir.** Job "concluído" significa que já virou de-para ou receita; se a rodada morrer no meio, a posse vence e outra rodada refaz (idempotente).
- Certo: `src/sync/fila.ts` passando `aoConcluir` para `executarJob`.
- Sinal na revisão: normalização ou efeito colateral chamado depois de `concluir`, ou fora do `aoConcluir`.

## Dados de paciente

**Parser de exportação copia campo a campo, nomeando cada um; da conta de paciente fica só o nome, nunca histórico nem documento** (ADR-0005 e ADR-0011). O assistente de IA nunca recebe o nome (ADR-0007).
- Certo: `lerProcedimentos` (`src/receita/ler-procedimentos.ts`) e o teste "não deixa sair nenhum dado de paciente".
- Sinal na revisão: espalhar o registro bruto (`...linha`, `Object.assign` do bruto) num tipo do Hub; coluna com nome, prontuário, matrícula ou guia de paciente; parser novo sem o teste de vazamento.

## Banco

**Tabela e função novas nascem fechadas ao navegador**: RLS ligado e forçado, sem policy, privilégios de `anon`/`authenticated` revogados, `search_path = ''` nas funções, e a tabela/função acrescentada a `src/integracao/isolamento-do-navegador.test.ts` com corpo real (a recusa tem que ser `401`/`42501`, não `400`/`404`).

## Telas

**Toda tela segue `docs/padrao-de-telas.md`**: um dos quatro tipos, `Tela` e `CabecalhoDaTela` no topo, componente do shadcn e texto sem código interno. Modelo: a Conferência (issue 59).
- Sinal na revisão: segundo menu, duas buscas na mesma tela, `<button>`, `<select>` ou `<table>` escritos à mão, chave ou código do sistema à vista, ação da linha cortada a 1400 px.
