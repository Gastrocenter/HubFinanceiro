# 33 — DRE gerencial

Status: needs-info

**Tipo:** HITL na ligação das linhas, depois AFK · **Depende de:** 11, 16 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O finora tem um DRE (`js/pages/dre.js`) com as linhas de sempre: receita bruta, deduções, receita líquida, custos, margem bruta, pessoal, administrativas, comerciais, EBITDA, resultado financeiro, IR e CSLL e lucro líquido. Ele tem regime de caixa ou de competência, comparação com o mês anterior ou evolução de 6 meses, um clique em cada linha para ver as contas, e botões para imprimir e exportar.

O Hub já tem as categorias (issue 11), mas não sabe em que linha do DRE cada uma entra. A cascata do resultado (issue 18, `montarCascata`) mostra o caminho do dinheiro, mas não é um DRE.

## O que precisa de decisão (gestão e contabilidade)
1. **Ligação das categorias:** em qual linha do DRE entra cada categoria do Hub. Proposta: uma coluna "linha do DRE" na tela de Categorias, editável por quem revisa cadastros, com estas linhas:
   - receita bruta, deduções, custos dos serviços;
   - pessoal, administrativas, comerciais;
   - receitas financeiras, despesas financeiras, IR e CSLL;
   - fora do DRE.
2. **Repasse médico:** se entra como custo dos serviços, como no finora. É o que a margem bruta dos indicadores já supõe.
3. **Competência:** que data vale como competência de uma conta. As opções são o `mes` do ProDoctor, a data de inclusão ou a data do atendimento (só na receita, pelo `recebiveis`). Sem essa resposta, a v1 sai só em regime de caixa.
4. **Plano do Omie:** se as linhas do DRE devem seguir o plano de categorias que a contabilidade montar no Omie (issue 23). Se sim, esta issue espera esse plano.

## O que construir (depois das respostas)
- Uma tela **DRE gerencial** (`/dre`), com a permissão `ver_contas`:
  - **blocos:** receita líquida, margem bruta, margem EBITDA e lucro líquido;
  - **tabela:** com subtotais e o resultado final em destaque; cada linha abre as contas dela.
- **Pílulas:** Caixa e Competência (se decidido); "Mês × anterior" ou "6 meses".
- **Exportar** em CSV e **imprimir**, com o CSS de impressão que esconde o menu e os botões.
- **Soma no banco:** uma função nova que agrupa as contas pela linha do DRE, com as mesmas exclusões do resultado.
- **"Sem linha":** categoria sem linha do DRE vira pendência na conferência, como o item sem categoria.

## Critérios de aceite
- [ ] Em regime de caixa, o lucro antes de "fora do DRE" é igual ao resultado realizado do painel.
- [ ] Toda categoria tem uma linha, ou aparece como pendência.
- [ ] Cada linha abre as contas que a somam, com o mesmo total.
