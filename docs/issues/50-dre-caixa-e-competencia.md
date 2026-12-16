# 50 — DRE por caixa e por competência

Status: needs-info

**Tipo:** HITL nas regras, depois AFK · **Depende de:** 33, 44 · **Origem:** reunião de 14/12/2026

## Já decidido na reunião
- Um botão no DRE alterna entre **caixa** e **competência**. Caixa é o que o DRE já faz: a data em que foi pago ou recebido.
- **Receita e repasse:** data do atendimento, mesmo que o médico seja pago meses depois.
- **Pacote pré-pago:** no caixa, o valor cheio no pagamento; na competência, a cada sessão feita.
- **Material miúdo:** sem rateio por consulta.

## O que os dados do Hub mostram (lidos em 14/12/2026)
1. **A sessão do pacote chega com valor zero.** Em out/2026, as aplicações de tirzepatida vieram com R$ 0,00, e o valor inteiro veio na linha do protocolo ("4 doses"). O abatimento por sessão, citado na reunião, não está na exportação. O Hub também não liga a sessão ao pacote, porque não guarda paciente (ADR-0005).
2. **O repasse demora a fechar.** Dos 2.670 procedimentos de out/2026, 365 têm repasse; dos 2.560 de nov/2026, nenhum. De dez/2025 a jul/2026, a cobertura fica entre 44% e 48%: parte dos procedimentos nunca gera repasse. A maior parte do valor fecha em até 3 meses.
3. **Nem toda a produção é receita da clínica.** Nos convênios "Pagto Direto para o Médico" são R$ 74 mil de produção em out/2026. Na Unimed, o honorário vai direto ao médico (issue 44): em todo o histórico do Hub, R$ 2,27 milhões para os médicos e R$ 99 mil para a clínica.
4. **O Hub não tem a data de emissão da nota.** Tem a inclusão, o vencimento e a efetivação da conta.

## Decisões que faltam

| # | Pergunta | Proposta |
|---|---|---|
| 1 | Como reconhecer a receita de cada sessão do pacote? | Ver com a Sabrina se outro relatório do ProDoctor traz o abatimento. Se não, dividir o valor do protocolo pelo número de doses. |
| 2 | O que mostrar do repasse que ainda não fechou? | Marcar o mês como parcial e mostrar quantos procedimentos estão sem repasse. Não estimar. |
| 3 | O que o médico recebe direto entra na receita? | Não. A receita é só a parte da clínica, como já avisa a planilha do DRE. |
| 4 | Qual é a data das despesas avulsas? | O resumo da reunião diz inclusão ou nota; na gravação, foi dito "data de compra, de pagamento". Usar a inclusão. |

## Critérios de aceite
- [ ] O modo caixa não muda nenhum número do DRE de hoje.
- [ ] O repasse entra no mês do atendimento, mesmo num lote com vários meses.
- [ ] Nenhum procedimento aparece duas vezes (na venda do pacote e na sessão).
- [ ] Mês com repasse em aberto aparece como parcial, com a quantidade.
- [ ] Um mês já fechado conferido com a Sabrina.
