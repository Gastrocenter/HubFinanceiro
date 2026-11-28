# 13 — Unidade pelo convênio na receita e nos repasses

Status: ready-for-agent

**Tipo:** AFK + verificação manual · **Depende de:** 12 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## Problema
Toda a receita (32.446 procedimentos) e todo o repasse (15.437) estão no local ProDoctor Stella Central (código 1), numa única empresa. A Albert Sabin não tem local próprio no ProDoctor.

## Fatos levantados (28/11/2026, só nomes de convênio e contagens)
- O que separa a Sabin é o **convênio**. O ProDoctor cria um convênio por unidade, com o sufixo no nome: "Unimed Juiz de Fora - Unidade Sabin", "Particular - U Sabin PIX", "Cassi - 0Unidade Sabin", "Internado Unidade Albert Sabin - Outros Convênios" etc. São cerca de 30 convênios e uns 7 mil procedimentos.
- O sufixo varia: "Unidade Sabin", "0Unidade Sabin", ".Unidade Sabin", "U Sabin", "Unidade Albert Sabin".
- "Sabin Sinai" (676 procedimentos) e as variações com nome de pessoa ("Sabin Sinai - Monik Assis", "- Carolina", "- Victor Vitoi", "- UROJF", "- 0Unidade Sabin") são ambíguas. Também há procedimentos com "(SABIN SINAI)" na descrição.
- O profissional "xSabinest (Enfermagem Stella e Sabin)" atende nas duas unidades. A unidade continua vindo do convênio.

## O que construir
- O convênio do Hub ganha o campo **unidade** (Stella Central ou Albert Sabin, ou vazio).
- Uma migration de dados preenche a unidade pelo sufixo do nome. Os convênios "Sabin Sinai" (todas as variações, inclusive "Sabin Sinai - 0Unidade Sabin") ficam **em branco**, porque o usuário ainda não sabe a que unidade pertencem (decisão de 28/11/2026). O restante fica em Stella Central.
- Cadastros → Convênios mostra e edita a unidade, só para admin e financeiro, com auditoria.
- Convênio sem unidade vira uma pendência "a revisar", idempotente (como na issue 11, D-5). Os procedimentos dele aparecem só na aba "Todas", sob "Sem unidade".
- As abas da issue 12 passam a filtrar a receita e os repasses pela unidade do convênio.

## Critérios de aceite
- [ ] Função pura que lê a unidade a partir do nome do convênio, testada com todas as variações de sufixo acima e com "Sabin Sinai" retornando vazio.
- [ ] Tabela ou coluna nova com RLS ligado e sem policy, e o advisor de segurança rodado depois da migration.
- [ ] Receita de out/2026 em Stella Central + Albert Sabin + sem unidade = aba Todas, conferida em SQL.
- [ ] Editar a unidade de um convênio grava na auditoria e muda a aba dos procedimentos dele.
- [ ] Convênio novo sem sufixo reconhecível gera pendência na próxima sincronização.
- [ ] Nenhum dado de paciente exposto (ADR-0005).
