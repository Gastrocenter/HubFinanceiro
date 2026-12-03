# 33 — DRE gerencial

Status: ready-for-agent

**Tipo:** AFK, com revisão da ligação dos itens por quem revisa cadastros · **Depende de:** 11, 16 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md)); decidida em 03/12/2026 pelas [planilhas da clínica](../specs/planilhas-da-clinica.md) (D1, D2, Q1, Q2)

## Contexto
O finora tem um DRE (`js/pages/dre.js`). A clínica já tem o seu, na aba `DRE` da planilha de Conciliação Bancária: é o modelo, e não o do finora. As decisões que estavam abertas foram respondidas pela planilha e pelo usuário:
- **Regime de caixa:** a planilha agrupa pelo mês da quitação. Não há competência na v1.
- **Linhas:** as do plano gerencial da clínica, não as categorias do Hub. A categoria "Imposto" do Hub, por exemplo, junta despesas variáveis (PIS/COFINS, ISSQN) e tributárias (IPTU).
- **Repasse médico é custo variável.**
- **Por unidade**, como o resto do Hub (abas Stella Central, Albert Sabin e Todas).
- **A partir de outubro de 2026**, quando o financeiro passou para o ProDoctor. Sem importar a planilha.

O plano gerencial (121 itens em 16 grupos) está em [plano-gerencial.csv](../specs/plano-gerencial.csv).

## O que construir
- **Grupos do DRE e ligação dos itens:**
  - tabela `grupos_do_dre` com os 16 grupos e a ordem;
  - tabela `grupo_do_item` que liga o item do plano do ProDoctor (sem o sufixo da unidade, como em `categoria_do_item`) a um grupo. RLS ligado e sem policy, e toda mudança vai para a auditoria;
  - **carga inicial** pelo `plano-gerencial.csv`, casando os nomes sem acento e sem as palavras "Receitas sobre"/"Receitas". O que não casar sozinho (ex.: "Agência de Marketing" × "Agência de Propaganda", "Receitas Tirzepatida", "Receitas Testes Respiratório") fica sem grupo;
  - item sem grupo vira **pendência** na conferência, e a ligação se edita na tela de Categorias, numa coluna "Grupo do DRE".
- **Tela DRE** (`/dre`), com a permissão `ver_contas`, na aba e num intervalo de meses (padrão: os meses desde outubro de 2026 até o escolhido, no máximo 12):
  - **linhas, na ordem da planilha:** receita operacional (aberta por item), receitas não operacionais, custos variáveis, despesas variáveis, **margem de contribuição** (e %), despesas totais (7 grupos), **resultado antes do investimento**, investimento, **resultado após o investimento**, retirada e **resultado após a retirada**;
  - **colunas:** um mês por coluna, como a planilha, e o total;
  - **indicadores:** lucro médio dos últimos 3 meses antes e depois do investimento; margem de lucro com o aviso da planilha ("a receita não contempla o que os médicos recebem diretamente");
  - **cada valor** abre a tela de contas daquele mês, pela data de pagamento ou recebimento, já filtrada.
- **Soma no banco:** uma função que agrupa o realizado do mês (pela data de efetivação, com as exclusões de `contas_do_resultado`) por grupo e item do DRE.
- **Exportar** no layout da aba `DRE` (uma linha por grupo e item, uma coluna por mês) e **imprimir**, com o CSS de impressão que esconde o menu.

## Fora
- Competência (atendimento ou vencimento): fica para depois, se a gestão pedir.
- Histórico de janeiro a setembro de 2026 (decisão Q2).
- DRE por empresa (Matriz e Filial), como a planilha (decisão Q1).

## Critérios de aceite
- [ ] O resultado após a retirada é igual ao resultado realizado do painel no mesmo mês e aba, com investimento e retirada somados de volta como no painel.
- [ ] Todo item do ProDoctor com conta no período tem grupo, ou aparece como pendência.
- [ ] Cada valor abre as contas que o somam, com o mesmo total.
- [ ] A carga inicial liga pelo menos os itens cujos nomes batem com o plano; o resto fica listado como pendência.
- [ ] A exportação abre no Excel com as mesmas linhas e na mesma ordem da aba `DRE` da planilha.
