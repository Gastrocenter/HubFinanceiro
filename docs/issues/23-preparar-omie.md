# 23 — Preparar Omie: exportar categorias e cadastros para a implantação

Status: ready-for-human

**Fechada em 2026-12-04.** Implementada nos commits `ee79236` e `408fea8`; o status tinha ficado para trás.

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
- [x] Cada planilha baixa com os dados do banco, e os totais batem com as telas de contas nos mesmos 12 meses.
- [x] Nenhuma coluna traz dado de paciente.
- [x] Só admin vê a seção, e o download fica na auditoria.
- [x] A tela explica, em uma linha por planilha, onde aquilo entra no Omie.

## Comentários

### Implementação (01/12/2026)

- **Tela:** Controle → **Preparar Omie** (`/cadastros/preparar-omie`), só para admin (permissão nova `preparar_omie`). Cada cartão diz onde a planilha entra no Omie, o cuidado de uso e quantas linhas tem. Avisa no topo quando há contas sem categoria.
- **Downloads:** CSV que o Excel em português abre direto (BOM, `;`, valores como `1234,56`). Texto que o Excel tomaria por fórmula ganha um apóstrofo. A rota confere a permissão de novo e registra cada download na auditoria (`planilha_omie_baixada`, com o número de linhas e o período).
- **Banco** (migration `20261201203332_preparar_omie`):
  - `contas_do_resultado` continua o único lugar das exclusões e passa a devolver também o nome e o tipo do cliente ou fornecedor.
  - Três funções novas leem dela: `planilha_omie_categorias`, `planilha_omie_cadastros` e `planilha_omie_medicos`.
  - Cada uma roda em menos de 0,3 s.
- **Período:** do primeiro dia de 11 meses atrás até hoje (11 meses cheios e o mês corrente). As colunas dizem "no período", e a tela mostra o mês de início.
- **Cadastros:** o realizado no período (contas e valor pagos ou recebidos, pela data de efetivação) e o que está em aberto (contas e valor, de qualquer data) ficam em colunas separadas. Entra também quem só tem conta em aberto, porque essa conta ainda vai para o Omie. Revisão em `preparar_omie_revisao`.
- **Sem paciente:** o tipo "Paciente" fica fora dos cadastros, e o banco já recusa nome de paciente na conta (restrição `contas_sem_dado_de_paciente`). As categorias somam também as contas de paciente: são só totais, sem nenhum dado de pessoa, e a receita de particular vai para o Omie (ADR-0006). O "ficam fora" da especificação vale para os cadastros.

**Conferido em SQL.** De jan a dez/2026, a planilha de categorias soma o pago (R$ 743.642,81) e o recebido (R$ 1.041.632,58) iguais ao realizado do painel mês a mês, contando Investimento e Retirada. O teste `supabase/tests/preparar_omie.sql` cobre exclusões, paciente, unidades, contas em aberto e médicos (`TESTE_OK`).

**Em aberto.**
- Não verificado no navegador (o Hub exige login).
- Departamentos não têm importação por planilha no Omie: a planilha de unidades serve de roteiro para o cadastro à mão.
- Só "Nome/Razão Social" é coluna do modelo do Omie. As outras colunas são para a contabilidade conferir, porque o modelo oficial é protegido e o Hub não o reproduz.
- O Hub não sabe quem é PJ: a planilha de médicos traz quem tem repasse e não foi marcado como "não médico". Os ainda não revisados vêm com observação.
- A planilha de unidades é fixa no código até existir o cadastro de apps (issue 24).
- Os fornecedores vão só pelo nome do ProDoctor, que pode ter grafias diferentes para o mesmo fornecedor. A contabilidade deve unificar antes de importar.
