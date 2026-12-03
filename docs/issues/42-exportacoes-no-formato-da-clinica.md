# 42 — Exportações no formato das planilhas da clínica

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 23, 30, 32, 34, 40 · **Origem:** conversa de 03/12/2026 ([planilhas da clínica](../specs/planilhas-da-clinica.md), "Modelos de exportação" e D6)

## Contexto
O usuário pediu que toda exportação do Hub siga o layout das planilhas e relatórios que a equipe já usa, para ninguém mudar de hábito. Hoje cada "Exportar" do Hub tem colunas próprias.

## O que construir
- **Contas a pagar e a receber** (issue 30) e **lançamentos dos relatórios** (issue 34): no layout do relatório "Agrupado por grupo com data de vencimento" do ProDoctor.
  - Colunas: `codigo_localprodoctor; localprodoctor; tipo_de_contas; grupo_receitas_despesas; data_vencimento; historico; fornecedor_credor; forma_de_efetivacao; cheque; banco; valor; numerodocumento`.
  - `tipo_de_contas` é "CONTAS A PAGAR", "CONTAS A RECEBER", "CONTAS PAGAS" ou "CONTAS RECEBIDAS"; o valor a pagar sai negativo; a data sai como dd/mm/aaaa.
  - **Sem paciente:** o `historico` sai vazio, porque traz nome de paciente nas taxas de cartão, e o fornecedor de tipo Paciente sai como "Paciente".
  - Para isso, `listar_contas` passa a devolver a forma de efetivação, a conta corrente e o número do documento.
- **Movimentos do fluxo e das contas correntes** (issues 32 e 40): no layout da aba `PGR e REC`, com as colunas Vencimento, Quitação, Valor PAGO, Valor RECEBIDO, Conta, Plano de Contas, Unidade, Mês Caixa, Mês Vcto e Grupo, sem OBS1.
- **Cadastros para o Omie** (issue 23): fornecedores e médicos no **modelo oficial do Omie em xlsx** (versão 1.5.17):
  - o cabeçalho na linha 5 e os dados da linha 6, nas colunas B a BJ;
  - o código de integração `F###` para fornecedor e `M###` para médico, estável entre exportações (guardado no Hub, não recalculado);
  - as tags com a unidade (Stella, Sabin) e "Médico" (mais "Equipe Doc" quando a gestão marcar);
  - a observação começando com "Categoria: …".
- **Encoding:** continua UTF-8 com BOM e `;` (`montarCsv`), que o Excel em português abre. O ProDoctor exporta em Windows-1252, mas trocar não traz ganho e arrisca acento quebrado.

## Fora
- DRE: a exportação no layout da aba `DRE` é da issue 33.
- Fechamento do repasse: fica na planilha (decisão Q3).

## Critérios de aceite
- [ ] O CSV de contas abre no Excel com as mesmas colunas, na mesma ordem, do relatório do ProDoctor.
- [ ] Nenhuma exportação traz o histórico nem nome de paciente (teste com conta de tipo Paciente).
- [ ] O xlsx de cadastros abre no Excel e é aceito pela importação do Omie (conferido com a contabilidade).
- [ ] O código de integração de um cadastro é o mesmo em duas exportações seguidas.
