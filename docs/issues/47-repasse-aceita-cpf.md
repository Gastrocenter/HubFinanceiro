# 47 — O repasse aceita CPF além de CNPJ

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 25, 27 · **Origem:** pedido da gestão em 14/12/2026: há médico que recebe como pessoa física

## Decisões
- O médico tem CNPJ **ou** CPF, com a razão social ou o nome completo. O CPF fica em `profissionais.cpf`.
- A tela e a função são as mesmas: 11 dígitos é CPF, 14 é CNPJ. Os dois têm os dígitos verificadores conferidos, na tela e no banco.
- O envio acha pelo CPF o cadastro que já existe no Omie e não cria outro.
- O CPF completo só aparece em Cadastros → Profissionais e no cadastro do Omie. Na auditoria e na origem do título sai mascarado (`***.456.789-**`). A regra de paciente (ADR-0005) não muda.

## Ordem de publicação
A tela lê a coluna nova: a migration `repasse_aceita_cpf` precisa entrar antes do deploy, e antes de `repasse_com_desconto`, que a usa.

## Critérios de aceite
- [x] CPF e CNPJ válidos são aceitos; dígito errado é recusado com a mensagem certa.
- [x] Título de médico com CPF fica pronto e usa o cadastro que já existe no Omie.
- [x] CPF mascarado na auditoria.
- [ ] Migrations aplicadas e advisor de segurança rodado.
- [ ] CPF de Lavínia, Sabrina e Ronaldo gravado em produção (planilha de cadastros do Omie, M028, M031 e M032). Tatiana (M034) espera a confirmação de que ainda recebe.
