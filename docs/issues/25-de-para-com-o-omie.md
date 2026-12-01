# 25 — De-para com o Omie: categoria, unidade e médico PJ

Status: ready-for-agent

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
- [ ] Toda conta mostra, na tela de contas, se está pronta para o Omie ou o que falta (unidade, categoria do Omie ou fornecedor).
- [ ] Mudar uma ligação audita quem mudou, o antes e o depois.
- [ ] CNPJ de médico PJ é validado (dígitos verificadores) antes de salvar.
