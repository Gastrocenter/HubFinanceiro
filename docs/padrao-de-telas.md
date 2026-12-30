# Padrão de telas do Hub

Toda tela nova ou refeita segue este documento. Ele diz **o que** a tela mostra e **com que peça**; o visual (cores, cantos, fontes) já vem dos componentes e do `globals.css`, na identidade do finora.

Antes de desenhar, carregue a skill `usability-hci` (`.agents/skills/usability-hci`) e responda: quem abre esta tela, para fazer o quê, e qual é a próxima ação dela? Se a resposta não estiver visível sem rolar, a tela está errada. Modelo pronto para copiar: **Conferência** (`src/app/(hub)/(configuracoes)/conferencia/`).

## Os quatro tipos de tela

| Tipo | Serve para | Ordem dos blocos | Exemplo |
|---|---|---|---|
| Fila de trabalho | resolver o que está pendente | cabeçalho, alerta (só se houver problema), abas, tarefas agrupadas por tipo; os registros de cada tarefa em tela própria | Conferência |
| Lista | achar e abrir um registro | cabeçalho com a ação principal, uma barra de filtros, tabela | Fornecedores |
| Ajustes | ligar, desligar, configurar | cabeçalho, um cartão por assunto, com o estado dentro do próprio controle | Ligações e envio |
| Painel | entender números | cabeçalho com o período, indicadores, gráficos e tabelas | Dashboard |

## Regras

1. **Um cabeçalho só.** `Tela` e `CabecalhoDaTela` (`src/components/tela.tsx`): nome, uma frase, e no máximo uma ação principal. Tela dentro de outra tem `voltar`.
2. **Sem segundo menu.** Quem navega é o menu lateral, os cartões de Configurações e a trilha no topo.
3. **Primeiro o que pede ação.** O que está certo se resume em uma linha; o detalhe fica atrás de um clique.
4. **Agrupe o trabalho.** Vinte registros com o mesmo problema são uma tarefa, não vinte linhas soltas.
5. **Uma busca e uma barra de filtros por tela.** Tudo nela muda a mesma lista.
6. **Fale como quem usa.** Nada de código interno, nome de tabela, rota ou chave (`PD-STELLA_CENTRAL-1-47966` é "conta nº 47966"). O botão diz o resultado ("Marcar como conferida"), não "OK".
7. **Diga a consequência antes de confirmar**, sobretudo o que mexe em dinheiro ou envio, e se dá para desfazer.
8. **Em lote só o que não muda dinheiro nem envio**; a regra fica no servidor, não só na tela.
9. **Nada cortado.** A ação da linha aparece a 1400 px sem rolar para o lado; no celular a tabela vira cartão (`cartao` do `DataTable`).
10. **O endereço guarda o estado** (aba, filtro, período): o voltar do navegador e o link copiado funcionam.
11. **Vazio explica.** `Vazio` diz por que não há nada e o que fazer.

## Qual componente usar

Sempre o shadcn de `src/components/ui/`; falta algum, instale com `npx shadcn@latest add <nome>` e não sobrescreva os que já têm ajuste nosso. O lint (`eslint.config.mjs`) recusa `<button>`, `<select>`, `<textarea>`, `<table>` e `<input>` à vista feitos à mão nas telas.

| Preciso de | Uso |
|---|---|
| trocar de lista ou assunto na mesma tela | `AbasDaTela` (sobre `Tabs`), uma fileira só |
| filtrar por um valor | `FiltroNoEndereco` (sobre `Select`), na barra do `DataTable` (`filtros`); por um ou vários entre muitos, `FiltroDeVarios` |
| ligar e desligar | `Switch`, com o efeito escrito ao lado |
| duas ou mais ações numa linha | `DropdownMenu` no botão "⋯"; uma ação só, botão |
| excluir, desativar ou o que não se desfaz | `AlertDialog` |
| pedir dados para concluir a ação | `Dialog` com `FormularioDeAcao` |
| ver o detalhe sem sair da lista | `Sheet`; a conta, em Contas a pagar e a receber, abre num pop-up (`Dialog`), a pedido do usuário em 30/12/2026 |
| campo de formulário para escolher um entre muitos | `CampoDeEscolha`, com busca; poucas opções, `Select` |
| escolher um entre muitos (categoria, cadastro do Omie) | `EscolherNaLista`, com busca e "Salvar" |
| tabela de um painel, com somas e ordem por coluna | `TabelaDeNumeros` (vem pronta do servidor); no celular vira cartão sozinha, sem os dados zerados; a coluna do "⋯" leva `noCartao: "acao"` e vai para o canto |
| um assunto dentro da tela (título, frase, filtro ou exportar, nota) | `BlocoDaTela` |
| levar a tela para fora | `BotaoDeExportar`; com mais de um arquivo ou impressão, `MenuDeExportar` |
| páginas cortadas no servidor | `PaginasNoEndereco` |
| carregar o conteúdo com o cabeçalho já à vista | `EsqueletoDeTela` com `soConteudo` |
| lista de registros com busca, seleção ou ação | `DataTable`; no cartão do celular, a ação no canto e `DadoDoCartao` para cada dado |
| lista de tarefas | `LinhaDeTarefa` (sobre `Item`) |
| escolher um mês | `Select` com os meses por nome; `type="month"` vira texto solto no Firefox |
| estado de um registro | `Status` |
| aviso que muda o que a pessoa deve fazer | `Alert`, com o botão em `AlertAction` |

## Antes de entregar

- Abrir com dados reais a 1400 px e a 390 px: nada cortado, nenhuma rolagem lateral da página. Dentro de uma caixa que rola, um texto `sr-only` pede `relative` na caixa, ou alarga a página inteira.
- Percorrer só com o teclado: o foco aparece e a ordem faz sentido.
- Ver a tela vazia, com erro e com muitos registros.
