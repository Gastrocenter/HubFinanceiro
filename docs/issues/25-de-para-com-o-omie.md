# 25 — De-para com o Omie: categoria, unidade e médico PJ

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 24 · **Origem:** ADR-0006

## Contexto
Uma conta só pode ir para o Omie quando o Hub sabe três coisas: para qual app ela vai (pela unidade), com qual categoria do Omie e para qual fornecedor ou cliente. Esta issue cria essas ligações. Nenhuma delas sobrescreve o ProDoctor.

## O que construir
- **Categoria:** cada categoria do Hub aponta para uma categoria do Omie em cada app, escolhida da lista sincronizada (issue 24).
  - A escolha fica em Cadastros → Categorias e vai para a auditoria.
  - Categoria sem ligação aparece como pendência.
- **Unidade da conta:** quando a raiz do plano não diz a unidade (raiz fora de 1, 2 e 3), a unidade é definida no Hub por item do plano e vale para todas as contas desse item, como a categoria (issue 11).
  - Uma conta pode ter exceção própria.
  - Conta sem unidade vira pendência, como o convênio sem unidade (issue 13).
- **Departamento:** cada unidade aponta para um departamento do seu app.
- **Médico PJ:** o profissional médico ganha CNPJ e razão social em Cadastros → Profissionais. Sem esses dados, o repasse dele não pode ser enviado (issue 27).
- **Cliente e fornecedor:** um nome de fornecedor ou um convênio pode ser ligado a um cadastro que já existe no Omie. O que não tiver ligação é criado no envio (issue 26).

## Critérios de aceite
- [x] Toda conta mostra, na tela de contas, se está pronta para o Omie ou o que falta (unidade, categoria do Omie ou fornecedor).
- [x] Mudar uma ligação audita quem mudou, o antes e o depois.
- [x] CNPJ de médico PJ é validado (dígitos verificadores) antes de salvar.

## Comentários

### Decisões com o usuário (04/12/2026)
- **A categoria do Omie é ligada por item do plano** (sem o sufixo da unidade), não pela categoria do Hub: a contabilidade recebe o detalhe (FGTS separado de salário).
- **Uma ligação vale nos dois apps:** o plano de categorias do Omie é o mesmo nas duas empresas. Código que não existir num app vira falta só nas contas daquele app.
- **Saiu do escopo a unidade por item** (raiz fora de 1, 2 e 3): no banco só existe a raiz 0, abertura e fechamento de caixa, que não vai ao Omie.
- **Construir já:** o Omie ainda tem o plano padrão e o departamento "Sua Empresa". As ligações ficam por fazer até a contabilidade montar o plano; a varredura diária (issue 24) traz o plano novo.

### Implementação (04/12/2026)
- **Banco** (migration `20261204131101_omie_de_para.sql`, teste `supabase/tests/omie_de_para.sql`):
  - `categoria_omie_do_item`, `departamento_omie_da_unidade` e `cadastro_omie_ligado`, cada uma gravada por uma função que confere e audita o antes e o depois.
  - `categorias_omie_lancaveis`: o que aceita lançamento em cada natureza (não totalizadora, ativa, fora de transferência, despesa para a pagar e receita para a receber).
  - `profissionais.cnpj` e `razao_social`, os dois juntos; `cnpj_valido` aceita o CNPJ numérico e o alfanumérico (IN RFB 2.229/2024). Razão social até 60 caracteres, o limite do Omie.
  - `prontidao_omie()`: a regra única do que falta a cada conta (unidade, categoria do Omie, departamento, fornecedor ou cliente). Paciente vai no cliente genérico do app, então não falta.
  - `conferir_de_para_do_omie()`: pendências `item_sem_categoria_do_omie` e `unidade_sem_departamento_do_omie`, **só nos apps com data de corte** (antes dela nada vai ao Omie). Fecham sozinhas ao ligar; o banco recusa resolver à mão. Roda depois da sincronização de contas, de cada ligação e da leitura de categorias ou departamentos do Omie.
- **Telas:**
  - Cadastros → Categorias: coluna e botão "Omie" por item, com busca no plano do Omie.
  - Cadastros → Profissionais: coluna "PJ (repasse no Omie)" para médico, com CNPJ e razão social.
  - Cadastros → Fornecedores: pílula Convênios e coluna Omie por app ("criado no envio" ou ligado a um cadastro existente).
  - Cadastros → Omie (aba nova): o departamento de cada unidade e quanto falta ligar.
  - Contas a pagar e a receber: coluna Omie ("Pronta", "Falta …" ou "Não vai ao Omie").

### Falta para fechar (precisa de gente)
1. A contabilidade monta o plano de categorias e o departamento de cada empresa no Omie.
2. Depois da varredura seguinte, ligar cada item em Categorias e o departamento de cada unidade em Cadastros → Omie.
3. Cadastrar CNPJ e razão social dos médicos PJ em Profissionais.

