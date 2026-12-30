# 59 — Padrão de telas e a Conferência como modelo

Pedido (29/12/2026): as telas de Configurações, a começar pelo segundo menu, não têm boa experiência de uso, e isso se repete no projeto. Resolver e padronizar, com componentes do shadcn.

## Decisões
- O segundo menu de Configurações sai: ficam a página de cartões e a trilha no topo.
- O padrão está em `docs/padrao-de-telas.md`; a skill `usability-hci` (MIT, https://github.com/strzyzewski/hci-ux-skill, commit `9f92d04`) fica no projeto, em `.agents/skills`.
- A Conferência mostra tarefas por tipo (`src/conferencia/tarefas.ts`), não linhas. Cada uma diz o que causa e leva ao lugar de resolver.
- Conferir várias de uma vez só nos tipos que apenas pedem confirmação (conta, procedimento e repasse apagados; repasse sem procedimento). Cada pendência fecha na sua transação, por `resolver_pendencia`, com a mesma justificativa: sem migration.
- `shadcn/tailwind.css` entra no `globals.css`: sem ele as variantes de estado (`data-active`, `data-checked`, `data-open`) não funcionavam.

- Receita abre no resumo (unidade e profissional); a lista de procedimentos fica na segunda aba (`?ver=procedimentos`). Link antigo com `?glosa=` ou `?pagina=` abre nela.
- A produção por unidade do Dashboard mostra uma medida por linha: com oito medidas em colunas, ela não cabia no bloco.
- A etiqueta de variação mostra só o percentual e o mês; a diferença em reais fica no título.
- Convênio que não é de nenhuma unidade é marcado "Não se aplica" em Cadastros, um a um ou vários de uma vez, e para de avisar; convênio inativo no ProDoctor também não avisa (aprovado em 30/12/2026). Receita e repasse não mudam: os dois continuam só em Todas. Os avisos caíram de 225 para 51.
- Contas: o prazo é a aba (mês inteiro, vencidas, vencem em 7 dias, pagas no mês), a etapa e a categoria ficam na barra de filtros, e período, tipo de data, situação e fornecedor em "Mais filtros". "Enviar todas as prontas" sai do topo e fica junto de onde se marca para enviar.
- Repasses abre em "Por médico"; o resumo do mês virou a segunda aba (`?ver=resumo`; o link antigo `?resumo=1` continua valendo). Uma ação à vista por linha (Aprovar ou Enviar); extrato, PDF, comprovante e devolver ficam no "⋯".
- Conciliação sem extrato não mostra números: zerados, eles diziam "100% conciliado" numa conta que nunca foi lida.
- A trava de lint não vale para o login (desenho próprio), o extrato do médico (papel) e o styleguide.

## Etapas
- [x] 1. Base: segundo menu, skill, componentes, padrão escrito
- [x] 2. Conferência
- [x] 3. As outras telas de Configurações
  - [x] Usuários, Ligações e envio, Auditoria
  - [x] Cadastros, Fornecedores, Categorias, Preparar Omie, Minha conta
- [x] 4. O resto do Hub, por gravidade
  - [x] Painéis: Dashboard, Receita, Convênios, Médicos, DRE, Relatórios
  - [x] Trabalho: Contas
  - [x] Trabalho: Conciliação, Repasses, assistente
- [x] 5. Lint que recusa botão, campo e tabela feitos à mão
