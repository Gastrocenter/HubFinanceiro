# 35 — Médicos e produtividade

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 06, 07 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O finora tem uma tela de médicos (`js/pages/medicos.js`):
- o ranking de produtividade;
- uma página por médico, com procedimentos em 12 meses, média por dia da semana e histórico de repasse.

O Hub já tem esses dados por atendimento. Em `recebiveis` há médico, convênio, procedimento, data, valor, glosa e recuperado: 32.704 linhas de dez/2025 a dez/2026, de 36 profissionais e sem dado de paciente. O repasse fica em `titulos_repasse`.

## O que construir
Uma tela **Médicos** (`/medicos`), com as permissões `ver_receita` e `ver_repasse`:
- **Visão geral,** no período escolhido (Mês, 3 meses ou 12 meses, em pílulas) e na aba:
  - **blocos:** procedimentos, produzido, média por dia e média por médico;
  - **ranking:** médico, especialidade, procedimentos, produzido, glosa, ticket médio e repasse. Ordena por qualquer coluna e exporta em CSV.
- **Página do médico** (`/medicos/[id]`):
  - **blocos:** procedimentos, produzido e repasse do período;
  - **procedimentos em 12 meses** (barras), **média por dia da semana** e os **procedimentos mais feitos**;
  - **histórico de repasse:** os títulos por mês, com o valor e, quando houver, a data em que a conta foi paga (pelo `num_repasse` da conta a pagar).
- **Quem entra:** só os profissionais marcados como médico (`eh_medico`), mais um item "não revisados" que abre Cadastros. Quem não tem de-para aparece pelo nome de origem, como na tela de receita.
- **Soma no banco:** funções novas sobre `recebiveis` e `titulos_repasse`, com as mesmas regras do `resumo_receita` (bruto, glosa, recuperado e líquido).

## Fora
- **Taxa de ocupação:** o Hub não recebe a agenda de atendimentos.
- **Cadastrar ou editar médico:** isso continua no ProDoctor. O Hub só marca quem é médico, em Cadastros.

## Critérios de aceite
- [ ] No mês, a soma do ranking é igual ao total da tela de receita na mesma aba.
- [ ] O repasse de cada médico no mês é igual ao da tela de repasses.
- [ ] A média por dia da semana conta só os dias em que houve atendimento, e a tela diz isso.
- [ ] Teste em SQL com um profissional sem de-para e um marcado como não médico.
