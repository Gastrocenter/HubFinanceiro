# 49 — Extrato discriminado do repasse, para o financeiro e para o médico

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 37, 44, 46, 47 · **Origem:** reunião de 14/12/2026; escopo revisto em 16/12/2026

## Para quem
- **Financeiro**, dentro do Hub: confere o valor a pagar de cada médico, procedimento por procedimento.
- **Médico**, fora do Hub: recebe o extrato do financeiro, em PDF ou CSV. O médico não tem login no Hub.

O texto da tela serve aos dois: fala com o médico, sem jargão do sistema ("lote", "valorRepassado", "título").

## O que já existe (commit `10f399f`)
Em `/repasses`, clicar no valor de um profissional abre o extrato do mês, por lote, com bruto, imposto e líquido, e o rodapé leva do líquido ao valor a pagar (issue 44). Tela e CSV saem de `montarExtrato` (`src/repasses/situacao.ts`). É a base desta issue.

## Problemas encontrados em out/2026 (lidos em 16/12/2026)
1. **A Unimed não fecha na tela.** Uma polipectomia aparece com bruto R$ 1.098,48, imposto R$ 0,00 e líquido R$ -52,11. O médico recebeu R$ 1.046,37 direto da Unimed e devolve R$ 52,11, a parte da clínica, mas nada disso aparece.
2. **A coluna "Função" vem vazia** em todas as linhas.
3. **Lote não diz nada ao médico.** Mediana de 25 procedimentos por médico, mas houve até 255 procedimentos, 38 lotes e 30 convênios num mês. O médico confere por convênio.
4. **Atendimento antigo misturado.** Fora da Unimed, 553 dos 1.224 procedimentos repassados em outubro são de atendimentos anteriores a setembro, o mais antigo de ago/2025.
5. **Glosa invisível.** 71 procedimentos repassados em outubro têm glosa no Hub.

6. **Fora da Unimed, a linha nem sempre fecha.** Em 567 linhas, Valor − Imposto = Parte do médico. Em cerca de 340, sobra ou falta perto de 10% do valor, que nenhum campo do ProDoctor explica: por exemplo, valor R$ 242,17, imposto R$ 43,59 e médico R$ 174,37, quando bruto menos imposto daria R$ 198,58. Pode ser a taxa administrativa (pergunta 4 da reunião de 17/12). A "parte da clínica" é sobre o total da conta, não sobre o valor do médico, por isso não fecha com o bruto.

## Decisões
- **Colunas:** Atendimento, Procedimento, Lote, Valor (`base_calculo_bruto`), Imposto, Taxa administrativa, Parte do médico (`valor_repassado_medico`), Parte da clínica (`valor_repassado_clinica`), No acerto (`valor_repassado`). Sai "Função".
- **Taxa administrativa** é valor − imposto − parte do médico (− parte da clínica, quando o médico recebeu direto). O nome é provisório: decisão de 16/12/2026, a confirmar na reunião de 17/12. Se a resposta for outra, troca o rótulo e a regra vai para `docs/convenios/`.
- **Parte da clínica para o médico:** só nas linhas em que ele a devolve (Unimed). O financeiro vê em todas, na tela do Hub. O CSV e a página do médico seguem a regra do médico (decisão de 16/12/2026).
- **Unimed:** a linha diz "Recebido direto da Unimed", e "No acerto" é negativo. A regra é a de [docs/convenios/unimed.md](../convenios/unimed.md); nada de regra por nome na tela, a marca vem de `valor_repassado` diferente da parte do médico.
- **Agrupamento:** um resumo por convênio no topo (procedimentos, valor, parte do médico, no acerto) e os procedimentos agrupados por convênio. O lote vira coluna, só no CSV e na visão do financeiro.
- **Marcas na linha:** "Atendimento de mmm/aaaa" quando o atendimento é de mês anterior ao do repasse; "Glosado R$ X" quando o recebível ligado tem glosa.
- **Débito mês a mês:** em Todas, o rodapé mostra de onde veio o débito anterior, um mês por linha, desde dez/2025 (`src/repasses/saldo.ts` passa a devolver o histórico).
- **Ainda sem repasse:** uma linha final com quantos procedimentos do médico estão produzidos e ainda sem repasse no ProDoctor, e o valor bruto deles (`a_repassar`). Informativo: não entra no valor a pagar.
- **Versão para o médico:** página própria, `/repasses/extrato?mes=&profissional=`, pronta para imprimir e salvar em PDF pelo navegador (CSS de impressão, sem biblioteca nova). Cabeçalho com a clínica, o mês, o nome do médico, e quem recebe (razão social e CNPJ, ou nome e CPF mascarado, como manda a issue 47). O CSV tem as mesmas colunas.
- **EquipeDoc (issue 46):** um extrato por quem recebe. Quando vários médicos têm o mesmo CNPJ, sai um extrato só para o CNPJ, com um bloco por médico e o total do CNPJ.
- **Sem paciente (ADR-0005).** O extrato não traz nome, prontuário nem conta do paciente.
- **Permissão:** `ver_repasse`. Baixar o extrato (PDF ou CSV) fica na auditoria, como os outros CSVs.

## Fatias
1. **Migration** (`20261216230029_demonstrativo_com_partes`, aplicada em 16/12/2026; advisor sem alerta novo; `medicos_convenios_e_repasses` TESTE_OK): `demonstrativo_de_repasse` passa a devolver `valor_repassado_medico`, `valor_repassado_clinica` e a glosa e o valor recuperado do recebível ligado, com as colunas novas no fim. Trocar o retorno exige `drop function` e recriar, com o mesmo `grant` e o teste de isolamento.
2. **Extrato na tela** (commit `deef3e4`): colunas novas, resumo e agrupamento por convênio, marcas de atendimento antigo e de glosa. `montarExtrato` continua pura e testada.
3. **Débito mês a mês e "ainda sem repasse"** (feito): `saldosDoMes` devolve a `origem` do débito, desde a última vez que zerou; a linha "ainda sem repasse no ProDoctor" vem de `a_repassar`, sem migration.
4. **Página para o médico** (feito): `/extrato?mes=&profissional=`, fora do menu do Hub, com "Imprimir ou salvar PDF". Cabeçalho com a clínica, o mês, o médico e quem recebe (CNPJ inteiro, CPF mascarado por `documentoParaMostrar`). A parte da clínica só aparece em "Devolve à clínica". Link "Versão para o médico" no extrato do financeiro.
5. **Extrato por CNPJ** (feito): `/extrato?mes=&cnpj=`, um bloco por médico e o "Total a pagar ao CNPJ" (soma do valor a pagar de cada um; o débito continua por médico, como na issue 44). Link "Extrato do CNPJ (N médicos)" quando o CNPJ tem mais de um médico. Em 16/12/2026 são dois CNPJs assim, o maior com 18 médicos (EquipeDoc).

## Critérios de aceite
- [x] O total do extrato é a soma dos títulos, com cada lote arredondado uma vez (`situacao.test.ts`).
- [ ] Em cada linha, Valor − Imposto bate com Parte do médico + Parte da clínica, ou a diferença é explicada; na Unimed, "No acerto" é menos a parte da clínica.
- [ ] O resumo por convênio soma o líquido do mês da tabela de repasses.
- [ ] O débito mês a mês leva ao mesmo "débito anterior" da tabela.
- [ ] A página para o médico imprime em A4 sem cortar colunas, sem menu do Hub.
- [ ] O extrato da EquipeDoc soma os 18 médicos e bate com a soma dos extratos individuais.
- [ ] Nenhum dado de paciente; CPF só mascarado.
- [ ] Conferido com o financeiro em out/2026: um médico comum, um da Unimed com débito e a EquipeDoc.

### Mudança de 17/12/2026 (Yuri): extrato numa aba própria e PDF no lugar do CSV
- A tabela por profissional ganhou a coluna **Extrato**: o botão Extrato (e o nome do médico) abre o extrato da clínica em `/repasses/extrato?mes=&aba=&chave=`, numa aba nova. O extrato deixou de abrir embaixo da tabela.
- O botão **PDF** abre o extrato do médico (`/extrato?...&pdf=1`) com a janela de impressão já aberta, para salvar em PDF. Abrir o PDF fica na auditoria (`extrato_em_pdf`).
- O **CSV do demonstrativo** saiu (rota `/repasses/demonstrativo` e `planilhaDoDemonstrativo`). O "Exportar" da tabela por profissional continua.
- Saíram da tela de repasses as tabelas **"Títulos por profissional e lote"** e **"A repassar"**. O que ainda não tem repasse continua no extrato de cada médico ("Ainda sem repasse no ProDoctor").
