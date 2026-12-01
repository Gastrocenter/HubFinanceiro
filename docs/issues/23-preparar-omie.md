# 23 — Preparar Omie: exportar categorias e cadastros para a implantação

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 11, 13 · **Origem:** sessão de perguntas com o usuário em 01/12/2026 (ADR-0006)

## Contexto
Os dois apps do Omie (um por unidade) estão contratados e vazios. O plano de categorias do Omie é da contabilidade. Ele precisa entrar **antes do primeiro lançamento**, porque depois o Omie não deixa excluir nem reordenar categorias, só desativar. Esta issue entrega à contabilidade o que o Hub já sabe, para ela montar o plano e os cadastros. Não toca no Omie e não precisa de credencial.

## O que construir
Uma seção **"Preparar Omie"** em Cadastros, só para admin, com downloads em planilha:
- **Categorias:** as categorias do Hub, com natureza (receita ou despesa), os itens do plano do ProDoctor ligados a cada uma e o total realizado nos últimos 12 meses (soma exata no banco, ADR-0004). É a proposta inicial para a contabilidade, que decide o plano final do Omie.
- **Unidades:** Stella Central (com a TNI) e Albert Sabin, que vão virar app e departamento.
- **Clientes:** os convênios, com a unidade e o número de contas nos últimos 12 meses.
- **Fornecedores:** os nomes de fornecedor e de prestador de serviço das contas, com o número de contas e o total nos últimos 12 meses. Também os médicos PJ do repasse.
- **Fora da exportação:** nenhum dado de paciente (ADR-0005). Ficam fora as contas do tipo "Paciente" e também os três tipos que não vão para o Omie (abertura e fechamento de caixa, transferências, transição de sistema).

Achados da pesquisa sobre o Omie (01/12/2026):
- **Clientes e fornecedores:** o Omie só importa pelo modelo oficial dele, protegido por senha. A planilha do Hub sai com as mesmas colunas, para copiar e colar no modelo (a obrigatória é "Nome/Razão Social").
  - Coluna vazia no modelo apaga o dado de um cadastro que já existe. A tela avisa isso.
- **Categorias:** entram pela "Planilha de Configuração" do Painel do Contador, só enquanto não houver lançamento com categoria. Cada grupo aceita até 99 categorias; códigos como 1.01.xx são receita e 2.01.xx são despesa.
- **Departamentos:** não há importação por planilha. São dois, cadastrados à mão em cada app.

## Critérios de aceite
- [ ] Cada planilha baixa com os dados do banco, e os totais batem com as telas de contas nos mesmos 12 meses.
- [ ] Nenhuma coluna traz dado de paciente.
- [ ] Só admin vê a seção, e o download fica na auditoria.
- [ ] A tela explica, em uma linha por planilha, onde aquilo entra no Omie.
