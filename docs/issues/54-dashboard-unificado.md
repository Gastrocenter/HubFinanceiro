# 54 — Dashboard: o Painel e os Indicadores numa tela só

Status: ready-for-agent

**Tipo:** AFK + revisão de tela · **Depende de:** 16, 17, 18, 19, 20, 45 · **Origem:** decisão de 16/12/2026

## Contexto
Painel e Indicadores mostram os mesmos números: o Painel já importa `IndicadoresDoMes`. A diferença é que o Painel responde "como está o mês" e os Indicadores repetem os mesmos tiles com uma explicação no fim. Duas telas para a mesma conta fazem o usuário duvidar de qual é a certa.

A decisão de 16/12/2026 é uma tela só, `/dashboard`, que **analisa tudo**. O Painel e os Indicadores somem.

## O princípio que decide o que entra
**O Dashboard analisa; as telas operacionais executam.**

- Entra o que **compara, explica ou mostra tendência**.
- Não entra o que **se resolve**: aprovar, enviar, pagar, cadastrar, ou listar vencimento por vencimento. Isso fica em Contas a pagar, Contas a receber, Repasses e Conferência.
- **Cada número tem uma tela dona.** O Dashboard mostra a leitura e leva para a dona, já filtrada. A lista completa, com exportação, fica na tela dona, nunca no Dashboard.
- Se um bloco não muda nenhuma decisão, ele sai.

Por isso saem do Painel de hoje: **"Próximos vencimentos"** (é operação, vai para Contas a pagar) e o quadro de cartões de **"Atenção"** (vira uma faixa compacta, e o detalhe fica nas telas donas). Fica **"Para onde vai"**, que é análise.

## Estrutura

```
Dashboard                                     [mês ▾]  [comparar ▾]  [Caixa|Competência]
Stella Central  |  Albert Sabin  |  Todas

 Precisa de atenção:  3 contas vencidas · 12 sem categoria · repasse de nov/2026 em aberto   →

 ┌ receita ────────┐┌ resultado ──────┐┌ margem ────────┐┌ vencido ───────┐┌ a pagar ───────┐
 │ R$ 421 mil      ││ R$ 45 mil       ││ 43%            ││ R$ 38 mil      ││ R$ 120 mil     │
 │ +8% vs nov      ││ −12% vs nov     ││ +2 p.p.        ││ 21 contas      ││ 40 contas      │
 └─────────────────┘└─────────────────┘└────────────────┘└────────────────┘└────────────────┘

 Resultado do mês                              Produção
  realizado × previsto (16)                     receita por mês e unidade (20)
  entradas × saídas em 12 meses (17)            por convênio · 5 maiores (36)
  cascata do resultado (18)                     por médico · 5 maiores (35)

 Despesas                                      Repasse
  para onde vai o dinheiro (17)                 devido · pago · a pagar
  atraso por idade (34)                         cobertura: X de Y sem repasse (50)

 DRE resumido: margem de contribuição · ponto de equilíbrio · resultado   [abrir DRE]

 Como calculamos ▸
```

### As cinco camadas
1. **Contexto:** período, comparação, abas de unidade e o regime Caixa × Competência (issue 50). Um período só vale para a tela inteira e fica no endereço, como hoje (`lerSelecao`).
2. **Faixa de atenção:** uma linha, não um quadro. Cada item é uma contagem com link para a tela dona. Sem cartões, sem arrastar.
3. **Cinco números:** receita de produção, resultado, margem de contribuição, vencido em aberto e a pagar do mês. Cada um com a variação contra o mês de comparação e um link para a tela dona.
4. **Análise:** quatro blocos — resultado, produção, despesas e repasse —, cada um com o gráfico que já existe e um "ver todos" para a tela dona.
5. **Fecho:** o DRE resumido, com o link para o DRE completo, e "Como calculamos" (`PREMISSAS`), colapsado.

## Regras de UX
- **Um período só.** Mês, comparação e aba no topo, valendo para tudo. Trocar o período não recarrega a página inteira: os blocos vêm do servidor pelo endereço, como hoje.
- **Cada bloco carrega sozinho** (`Suspense`), como no Painel de hoje: uma leitura lenta não segura as outras. Os blocos abaixo da dobra só carregam quando chegam perto da tela.
- **Permissão por bloco, não pela tela.** O Dashboard exige `acessar_painel`; cada bloco confere a permissão da tela dona e some para quem não a tem, sem erro e sem buraco no layout.
- **Um clique leva à tela dona, com o filtro no endereço.** Nada de modal com detalhe: modal no Dashboard vira uma segunda tela para o mesmo número.
- **Nada de ação.** Nenhum botão aprova, envia ou cadastra. O Dashboard pode mostrar "12 pendentes" e levar para lá.
- **Vazio explica.** Mês sem dado mostra o que falta e o que fazer (`MesSemDados`), como nas outras telas.
- **Parcial é explícito.** No regime de competência, quando o repasse do mês não fechou, o número afetado leva o selo `parcial` e a frase do porquê, como na issue 50.
- **Celular:** empilha na ordem de importância — atenção, números, resultado, produção, despesas, repasse. Gráfico com pelo menos 220px de altura; só a tabela rola na horizontal.
- **Acessibilidade:** cada bloco é uma `<section aria-labelledby>` com `h2`; todo gráfico tem o equivalente em tabela (ou `sr-only`) e funciona no teclado.
- **Impressão:** o Dashboard não é para imprimir. Quem imprime é o DRE.

## Regras de UI
- **Cor só com significado:** rosa para saída, oliva para entrada, amarelo para atenção, azul para informação. A paleta é a do Hub (`tile-*`), sem cor decorativa.
- **Um destaque por tela:** o resultado é o número maior; os outros quatro são do mesmo tamanho, para não competir.
- **Tipografia:** `font-heading` nos títulos, números em `tabular-nums`, variação com seta e sinal (nunca só cor).
- **Densidade:** o Dashboard é a única tela de leitura densa do Hub. As telas operacionais vão no sentido oposto (issues 30 e 37): tabela, ação na linha e poucos blocos.
- **Movimento:** nenhum. Sem animação de entrada, sem contador subindo.

## O que muda no código
- `/dashboard` nova; `/painel` e `/indicadores` redirecionam para ela, para favorito, link antigo e assistente continuarem funcionando.
- `src/app/(hub)/painel/*` vira `src/app/(hub)/dashboard/*`. O assistente importa `@/app/(hub)/painel/dados` (`src/assistente/ferramentas.ts`): o caminho muda junto.
- Menu: saem "Painel" e "Indicadores", entra "Dashboard" no topo (`LayoutDashboard`), em `src/dominio/menu.ts` e `src/components/icones-do-menu.ts`.
- Links fixos para `/painel`: `src/app/page.tsx`, `src/app/login/acoes.ts`, `src/app/convite/definir-senha.tsx`, `src/app/sem-acesso/page.tsx`, `src/components/barra-lateral.tsx`, `src/dominio/primeiros-passos.ts`.
- Testes que citam `/painel` e `/indicadores`: `src/dominio/menu.test.ts`, `src/dominio/primeiros-passos.test.ts`, `src/dominio/selecao.test.ts`, `src/lib/rota-sem-sessao.test.ts`.
- A permissão continua `acessar_painel`: renomear para `ver_dashboard` é cosmético e mexe em 8 arquivos, então fica para uma limpeza à parte.

## Fora
- Gráfico que dependa de dado que o Hub não tem (centro de custo, orçado).
- Comparação com o mesmo mês do ano anterior: a sincronização guarda 12 meses.
- Dashboard personalizável por usuário.
- Novos números: esta issue só reorganiza o que já existe.

## Critérios de aceite
- [ ] Todo número que existia no Painel e nos Indicadores continua na tela, com o mesmo valor no mesmo mês e aba.
- [ ] Nenhum bloco do Dashboard aprova, envia ou cadastra.
- [ ] Cada número e cada barra abre a tela dona com o filtro no endereço.
- [ ] Perfil sem `ver_repasse` vê a tela sem o bloco de repasse, e não um erro.
- [ ] `/painel` e `/indicadores` redirecionam, sem 404.
- [ ] Os cinco números aparecem antes dos blocos pesados; nenhum bloco segura os outros.
- [ ] Funciona no celular e no teclado.
- [ ] A busca (⌘K) acha "Dashboard" e não acha mais "Painel" nem "Indicadores".

## Resultado 2026-12-18 — primeira entrega
- `/dashboard` no lugar do Painel e dos Indicadores. `/painel` e `/indicadores` redirecionam (`next.config.ts`) com o mês e a aba no endereço.
- Camadas: período e aba; faixa "Precisa de atenção" numa linha (as mesmas regras do quadro de ações); os cinco números (resultado em destaque, receita de produção, margem de contribuição, vencido em aberto, a pagar no mês), cada um levando para a tela dona; resultado do mês com entradas × saídas; produção por unidade e "para onde vai"; os indicadores do mês e "Como calculamos" recolhido.
- Saiu "Próximos vencimentos" (é operação, fica em Contas a pagar) e o quadro de cartões de "Atenção". Também saíram os botões de Contas a pagar e a receber do topo.
- Menu: "Dashboard" no topo de Geral; a busca não acha mais "Painel" nem "Indicadores" (mas "painel" e "indicadores" continuam como palavras que acham o Dashboard).

**Ainda não feito:**
- O seletor Caixa × Competência: depende da issue 50, que está em `needs-info`.
- Os blocos de repasse (devido · pago · a pagar), produção por convênio e por médico (35, 36) e atraso por idade (34): nenhum estava no Painel, e esta issue só reorganiza o que já existe.
- Carregar os blocos abaixo da dobra só quando chegam perto da tela: hoje cada bloco já carrega sozinho (`Suspense`), mas todos começam juntos.

## Resultado 2026-12-18 — segunda entrega (pedido do Yuri)
- Saiu a faixa "Precisa de atenção": o Dashboard fica só com análise. O que pede ação continua nas telas donas.
- Os indicadores viraram **Indicador em foco**: lista dos oito à esquerda (valor e variação) e o escolhido em detalhe — número, comparação, tendência dos últimos 6 meses, "Como calculamos" e o link para a tela dona. A escolha fica no endereço (`?indicador=`).
- Ficaram oito: faturamento líquido (com bruto e glosa no detalhe), margem de contribuição, EBITDA gerencial (com a margem líquida no detalhe), ponto de equilíbrio, ticket médio, glosa, prazo médio de recebimento e produtividade. Saiu a taxa de ocupação, sempre vazia (o Hub não recebe a agenda). Porcentagem compara em pontos percentuais; prazo, em dias.
- O "Como calculamos" geral saiu: cada indicador mostra a própria conta.
