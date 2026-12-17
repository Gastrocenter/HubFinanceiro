# 44 — Unimed: o repasse é um desconto, e o débito passa de mês

Status: ready-for-human

**Tipo:** AFK, com conferência da gestão · **Depende de:** 07, 37 · **Origem:** feedback do financeiro em 14/12/2026, com a tela "Gerenciar Repasses" do ProDoctor

## Problema
O Hub somava o `valorRepassadoMedico` também na Unimed, como se a clínica devesse ao médico o honorário que ele já recebeu direto do convênio. Em out/2026, o total aparecia como R$ 330.362,87; o certo é R$ 139.834,31.

## Respostas do financeiro (14/12/2026)
- A Unimed paga o honorário direto ao médico. O depósito para a clínica já vem sem ele.
- Vale para todos os convênios Unimed (Juiz de Fora, Intercâmbio, pacotes e internados). Nenhum outro convênio é assim.
- Se o desconto passa do repasse do médico, o valor fica em débito e é descontado depois, até ele ter o que receber (exemplo: médicos do SEIB).

## Decisões
- **O valor do título é o `valorRepassado`** (substitui a D2 da issue 07). Na Unimed ele vem negativo, igual a menos o `valorRepassadoClinica`; nos outros convênios é igual ao `valorRepassadoMedico`. Nenhuma regra por nome de convênio.
- **Débito entre meses** (`src/repasses/saldo.ts`): só débito é carregado; o que sobra a favor do médico é pago no mês. Soma as duas unidades, como a planilha de fechamento, então só aparece na aba Todas. **Mudou em 17/12/2026 (issue 27):** o débito passou a ser de cada unidade; Todas mostra a soma. Conta desde dez/2025, o primeiro mês de repasse do Hub.
- **A margem do convênio** (`resumo_do_convenio`) continua com o `valorRepassadoMedico`: ali se tira da produção a parte do médico, receba ele de quem for.

## Critérios de aceite
- [x] Título da Unimed é negativo e abate o líquido do mês (`montarTitulos`, migration).
- [x] O débito atravessa os meses até haver repasse que o cubra (`saldo.test.ts`).
- [x] Quem só tem débito anterior continua na tabela.
- [x] Migration aplicada e advisor de segurança rodado.
- [ ] Out/2026 conferido por médico com o ProDoctor.
- [ ] Débito de cada médico conferido com o controle do financeiro.

## Antes de ligar o envio ao Omie
O lote com desconto fica bloqueado (motivo `valor`), mas os lotes positivos do mesmo médico iriam pelo valor cheio, sem o abatimento. O envio está desligado e nada foi enviado. A issue 27 precisa resolver isso antes: enviar o "valor a pagar" do mês, e não lote a lote, ou lançar o desconto no Omie.
