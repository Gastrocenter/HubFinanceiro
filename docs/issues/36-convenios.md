# 36 — Convênios: produção, glosa e a receber

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 06, 13 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
A tela de convênios do finora (`js/pages/convenios.js`) junta o que a clínica precisa saber de cada convênio:
- quanto produziu;
- quanto foi glosado e quanto foi recuperado;
- quanto falta receber;
- a evolução em 6 meses;
- as glosas em aberto.

Ela também tem uma tabela de preços e de repasse e um campo de "regras e particularidades".

No Hub, `recebiveis` traz convênio, glosa e recuperado por atendimento. São 94 convênios, com 586 linhas glosadas e 106 recuperadas. As contas a receber de tipo Convênio trazem o nome do convênio.

## O que construir
Uma tela **Convênios** (`/convenios`), com a permissão `ver_receita`:
- **Lista:** convênio, unidade (issue 13), produzido, glosa, taxa de glosa, recuperado e a receber, no mês e na aba. Ordena e exporta em CSV.
- **Página do convênio** (`/convenios/[id]`):
  - **blocos:** produzido, glosa, a receber e margem (produzido menos glosa menos repasse);
  - **evolução em 6 meses:** produzido, glosa e recebido;
  - **glosas do período:** as linhas com glosa, com data, procedimento, profissional, valor glosado e recuperado. Sem paciente.
- **A receber:** contas a receber em aberto do convênio, pelo nome.

## A verificar ao começar
- Se o nome do convênio na conta a receber (`cliente_fornecedor`) bate com o de-para do convênio. Se não bater em todos, o "a receber" usa o de-para, e o que sobrar vira pendência.
- Se a glosa do ProDoctor tem situação (em recurso, perdida). Se não tiver, a tela mostra só glosado e recuperado, sem o fluxo de recurso do finora.

## Fora (v1)
- **Tabela de preços e de repasse** e **regras do convênio:** o Hub não tem fonte para elas. Se a gestão quiser, viram um cadastro novo no Hub numa issue própria, sem tocar no ProDoctor.
- **"Faturar o mês" e registrar glosa:** o faturamento e a glosa são feitos no ProDoctor.

## Critérios de aceite
- [ ] A soma da lista no mês é igual ao total da tela de receita na mesma aba.
- [ ] A glosa e o recuperado de cada convênio conferem com o `resumo_receita`.
- [ ] Nenhuma coluna traz paciente.
