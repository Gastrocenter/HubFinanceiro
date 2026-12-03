# 41 — Orçado × realizado

Status: needs-info

**Tipo:** HITL nas metas, depois AFK · **Depende de:** 11, 34 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
Os relatórios do finora têm "Orçado × realizado": a meta mensal de algumas categorias por unidade, contra o que foi pago, com a barra de quanto da meta já foi usada. O Hub não tem metas.

## O que precisa de decisão (gestão)
1. **Quem define as metas** e com que permissão: proposta, quem tem `revisar_cadastros`.
2. **Em que nível:** por categoria do Hub e por unidade, mensal. Ou por linha do DRE (issue 33).
3. **Se a meta se repete** todo mês até alguém mudar, ou é lançada mês a mês.
4. **Quais categorias** entram na v1. No finora são insumos, salários, aluguel, energia e marketing.

## O que construir (depois das respostas)
- **Tabela de metas** (`metas_por_categoria`): categoria, unidade, mês de início e valor exato. RLS ligado e sem policy, e cada mudança fica na auditoria.
- **Edição das metas** na tela de Categorias.
- **Bloco "Orçado × realizado"** em Relatórios (issue 34): a meta, o pago no mês e a barra, em vermelho quando passa de 100%.

## Critérios de aceite
- [ ] O realizado de cada categoria é igual ao de "Maiores despesas" do painel.
- [ ] Mudar uma meta não muda os meses anteriores.

## Atualização de 03/12/2026
As planilhas da clínica ([planilhas da clínica](../specs/planilhas-da-clinica.md)) não têm metas por categoria. A única "meta" é a média dos últimos três meses do repasse por médico (aba "Média" da planilha de repasses). As decisões acima continuam abertas. Se as metas forem por grupo do plano gerencial, esta issue passa a depender da 33.
