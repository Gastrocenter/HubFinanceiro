# 12 — Controle "Período · comparar com" e abas de unidade comuns

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** nada · **Origem:** sessão de perguntas com o usuário em 28/11/2026 (painel e padrões comuns)

## O que construir
Um controle único no topo das telas do Hub: **Período · comparar com**. O período padrão é o mês corrente e a comparação padrão é o mês anterior, que o usuário pode trocar por outro mês. Os dois ficam no endereço e acompanham a navegação entre telas: abrir Repasses a partir da Receita mantém o mesmo período e a mesma comparação.

Junto vem o componente de abas **Stella Central | Albert Sabin | Todas** (com a TNI dentro de Stella Central), guardado no endereço da mesma forma.

Receita, Repasses e Contas a pagar/receber trocam os seletores próprios por esses dois componentes **sem mudar nenhum número**: é um prefactor para as issues 13 a 20. Nas contas, a aba continua saindo da raiz do código do plano (issue 11, D-2). Na receita e nos repasses, a aba aparece mas só filtra depois da issue 13; até lá, "Albert Sabin" mostra o aviso "produção da Albert Sabin ainda não separada no Hub" e nunca some em silêncio.

## Decisões (28/11/2026)
- Um controle só para todas as telas, e não um por tela.
- A comparação vale para todas as telas, e não só para o painel.
- Os filtros de período de / até da issue 11 (D-6) continuam no painel de filtros das contas. O controle comum define o mês, e o painel de filtros pode estreitar dentro dele.

## Critérios de aceite
- [x] Leitura e validação puras do período, da comparação e da aba a partir do endereço, com testes: um valor inválido cai no padrão, e o mês corrente sai no fuso de São Paulo.
- [ ] Receita, Repasses e Contas usam o controle comum, e os totais de out/2026 são os mesmos de antes da mudança.
- [ ] Ir de uma tela para outra pelo menu ou pela busca rápida mantém o período, a comparação e a aba.
- [ ] Com a aba Albert Sabin na receita e nos repasses, aparece o aviso, e não uma tela vazia.

## Comments

### 30/11/2026 — implementação
Feito, com testes unitários (`src/dominio/selecao.ts`, `src/contas/filtros.ts`) e build verdes. Falta a conferência na tela, com login, dos três critérios que ficaram abertos. O Chrome não estava conectado na sessão.

Decisões tomadas na implementação:
- Parâmetros do endereço: `mes`, `comparar` e `aba`. O padrão (mês corrente, mês anterior, Stella Central) não é escrito no endereço.
- **Receita e Repasses abrem no mês corrente**, e não mais no último mês com dados. Mês sem dados mostra um vazio com link para o último mês que tem.
- **Contas:** de / até só valem dentro do mês do topo. Aplicar o painel de filtros muda o mês para o da data final e corta o início no dia 1, então "esta semana" que atravessa dois meses fica só com a parte do mês final. Um link antigo só com de / até (anterior a esta issue) vale no mês da data final, e o número não muda.
- **Aba Stella Central** na receita e nos repasses mostra um aviso de que, até a issue 13, inclui também a produção da Albert Sabin. Sem o aviso, Stella e Todas mostrariam o mesmo número sem explicação.
- Na aba Albert Sabin dos repasses, o aviso cobre também a seção "A repassar".
- **A comparação ainda não muda nenhum número.** Ela é lida, levada entre as telas e mostrada no controle; o efeito chega com as issues 15 e 16.
- O menu, a busca rápida e a trilha levam mês, comparação e aba para a próxima tela.

### 22/12/2026 — aba Todas primeiro e comparação só no Dashboard
Pedido do usuário, em 22/12/2026:
- As abas passam a ser **Todas | Stella Central | Sabin**, e toda tela abre em **Todas**. O padrão que não vai para o endereço agora é Todas. Um link antigo com `aba=stella` continua abrindo em Stella Central.
- O "comparar com" só aparece no **Dashboard**, a única tela cujos números usam a comparação. As outras telas mostram só o mês.
