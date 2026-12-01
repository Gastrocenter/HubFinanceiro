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
- [x] Função pura que lê a unidade a partir do nome do convênio, testada com todas as variações de sufixo acima e com "Sabin Sinai" retornando vazio.
- [x] Tabela ou coluna nova com RLS ligado e sem policy, e o advisor de segurança rodado depois da migration.
- [x] Receita de out/2026 em Stella Central + Albert Sabin + sem unidade = aba Todas, conferida em SQL.
- [x] Editar a unidade de um convênio grava na auditoria e muda a aba dos procedimentos dele.
- [x] Convênio novo sem sufixo reconhecível gera pendência na próxima sincronização.
- [x] Nenhum dado de paciente exposto (ADR-0005).

## Comments

**Implementação (30/11/2026).**
- Coluna `convenios.unidade` (`stella`, `sabin` ou nula), na tabela que já tem RLS sem policy. Migration `20261201022412_unidade_do_convenio`; advisor de segurança rodado (só os avisos que já existiam).
- Regra pelo nome em `src/cadastros/unidade-do-convenio.ts`: "Sabin Sinai" (qualquer variação) fica em branco; "Sabin" como palavra inteira vai para Albert Sabin; o resto, Stella Central. A migration aplicou a mesma regra uma vez nos 302 convênios (243 Stella, 50 Sabin, 9 sem unidade), conferida nome a nome.
- Sincronização: convênio novo nasce com a unidade do nome; renomear na origem não muda a unidade (pode ter sido corrigida à mão). Depois de cada sincronização de convênios, `conferir_convenios_sem_unidade` abre ou fecha a pendência `convenio_sem_unidade`, idempotente. A pendência não se resolve à mão: fecha escolhendo a unidade.
- Cadastros → Convênios: coluna Unidade com Stella Central / Albert Sabin / Sem unidade (`revisar_cadastros`, só admin e financeiro), auditada em `unidade_do_convenio_alterada`, e o filtro "Sem unidade".
- `resumo_receita`, `resumo_repasses` e `a_repassar` recebem a aba (padrão `todas`, então o painel inicial não mudou). Na receita, o grupo "Por unidade" virou a unidade do convênio (o local do ProDoctor é sempre Stella Central) e só aparece em Todas. No repasse, numa aba de unidade, cada título entra só com as linhas dos convênios dela, arredondado uma vez.

**Conferido em SQL.**
- Receita out/2026: Stella R$ 370.667,14 + Sabin R$ 157.185,79 + sem unidade R$ 39.012,97 = Todas R$ 566.865,90 (igual à soma direta na tabela); 2.191 + 378 + 98 = 2.667 procedimentos.
- Repasse out/2026 e set/2026: Stella + Sabin + sem unidade = Todas, ao centavo. Hoje nenhum lote mistura as duas unidades.
- `supabase/tests/unidade_do_convenio.sql` deu TESTE_OK no banco real (auditoria da edição, troca de aba, pendência idempotente que fecha sozinha, recusa de resolver à mão); os testes antigos de `resumo_receita` e `resumo_repasses` também.

**Revisão (30/11/2026).**
- Convênio novo que chega na sincronização: com a marca da Sabin no nome, nasce Albert Sabin; sem ela (não há sufixo de Stella), nasce sem unidade e vira pendência, para o financeiro conferir (`unidadeDeConvenioNovo`). A regra "o resto é Stella Central" valeu só para o preenchimento inicial da migration.
- Repasses, aba Todas: tabela "Por unidade do convênio" com Stella Central, Albert Sabin e Sem unidade (migration `20261201024526_repasses_por_unidade`). Em out/2026: R$ 152.075,04 (262 títulos) + R$ 165.698,28 (115) + R$ 12.589,58 (20) = R$ 330.362,90 (397). Um lote que misture unidades conta nas duas, cada uma com a sua parte.

**Em aberto.**
- Não verificado no navegador (exige login): a coluna Unidade em Cadastros e as abas na Receita e nos Repasses.
