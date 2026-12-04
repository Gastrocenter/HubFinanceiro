# 09 — Validação com dados reais

Status: ready-for-human

**Fechada em 04/12/2026.** O usuário confirmou na conversa que a validação com dados reais foi feita e liberou o conector do Omie (issue 24). A lista de desvios não foi registrada nesta issue.

**Tipo:** HITL (Sabrina e Raíssa) · **Depende de:** 08

## Escopo
- Conferir o Hub contra as planilhas de um mês fechado (receita por médico, repasse, pendências).
- Cada desvio vira uma issue nova.

## Critérios de aceite
- [x] Um mês fechado conferido (confirmado pelo usuário; a lista de desvios não está registrada aqui).
- [x] Decisão de seguir para o conector Omie (04/12/2026). A F4 não foi decidida.

## Comentários

### Perguntas para a gestão e a contabilidade (01/12/2026, ADR-0006)
Nenhuma trava a issue 23. A partir da 24, as respostas são necessárias.
- O CNPJ de cada unidade, e se a TNI tem CNPJ próprio. Hoje ela vai para o app da Stella Central.
- A taxa de cartão vai para o Omie como título agrupado por dia e unidade (decisão atual), ou é tratada na baixa do recebimento, como diferença entre o bruto e o líquido depositado?
- Quem cria e mantém os dois apps do Omie (D12)? Onde ficam a chave e o segredo de cada um?
- O plano de categorias do Omie, montado pela contabilidade a partir da planilha da issue 23, antes do primeiro lançamento.
