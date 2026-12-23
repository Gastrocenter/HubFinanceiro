# Unimed

Última revisão: 17/12/2026

## Cadastros no ProDoctor

| ID no Hub | Nome no ProDoctor | Unidade | Procedimentos | Período | Repasse |
|---|---|---|---|---|---|
| 111 | Unimed - Consultas | Stella Central | 9.343 | dez/2025 a dez/2026 | nenhum |
| 118 | Unimed - Procedimentos sem Pacote | Stella Central | 870 | dez/2025 a dez/2026 | nenhum |
| 115 | Unimed Juiz de Fora - Procedimentos com Pacote (Endoscópicos e Dermatológicos) | Stella Central | 1.310 | dez/2025 a dez/2026 | desconto ou zero |
| 112 | Unimed Intercâmbio - Proced com Pacote (Endoscópicos e Dermatológicos) | Stella Central | 687 | dez/2025 a dez/2026 | desconto ou zero |
| 116 | Unimed Juiz de Fora - Unidade Sabin | Albert Sabin | 1.504 | dez/2025 a dez/2026 | desconto (negativo) |
| 113 | Unimed Intercâmbio - Unidade Sabin | Albert Sabin | 996 | dez/2025 a dez/2026 | desconto (negativo) |
| 117 | Unimed Juiz de Fora - Unidade Sabin - Pac. Internados | Albert Sabin | 162 | dez/2025 a dez/2026 | desconto; algumas linhas, parte do médico |
| 114 | Unimed Intercâmbio - Unidade Sabin - Pac. Internados | Albert Sabin | 101 | dez/2025 a dez/2026 | desconto; algumas linhas, parte do médico |

Procedimentos desde dez/2025. "Repasse": como o `valorRepassado` do ProDoctor vem nesse cadastro.

## Regras confirmadas

- **O honorário é pago direto ao médico.** A Unimed deposita para a clínica já sem a parte do médico. Vale para todos os cadastros da Unimed (Juiz de Fora, Intercâmbio, pacotes e internados). Nenhum outro convênio é assim. Fonte: financeiro, 14/12/2026 ([issue 44](../issues/44-desconto-da-unimed-no-repasse.md)).
- **O repasse é um desconto.** O título de repasse usa o `valorRepassado` do ProDoctor, que na Unimed vem negativo, igual a menos a parte da clínica. O lote negativo abate o repasse dos outros convênios no mesmo mês. Fonte: issue 44.
- **O débito passa de mês, em cada unidade.** Se o desconto passa do que o médico tem a receber, o débito fica para os meses seguintes, até ele ter o que receber. Conta desde dez/2025. O débito da Sabin só abate o repasse da Sabin, e o da Stella só o da Stella, porque cada unidade é um app do Omie; a visão de todas as unidades é a soma das duas. Fonte: issue 44; separação por unidade decidida por Yuri em 17/12/2026, porque Stella e Sabin são empresas diferentes, com CNPJs e apps do Omie próprios ([issue 27](../issues/27-repasse-vira-conta-a-pagar-no-omie.md)), no lugar de "soma as duas unidades".
- **A margem do convênio usa a parte do médico.** `resumo_do_convenio` desconta o `valor_repassado_medico`, receba o médico da clínica ou da Unimed. Fonte: issue 44.
- **Deflator de produção Unimed** é despesa variável no plano gerencial (código 3.1.10). Fonte: [plano-gerencial.csv](../specs/plano-gerencial.csv).
- **Envio ao Omie:** um título por médico, por unidade e por mês, com o valor a pagar depois do desconto e do débito anterior. Mês que fecha em débito não vira título. Vence no dia 20 do mês seguinte. Fonte: Yuri, 17/12/2026 ([issue 27](../issues/27-repasse-vira-conta-a-pagar-no-omie.md)). O título só vai depois de aprovado, e volta a esperar aprovação se o ProDoctor mudar o mês. Fonte: decisão de 16/12/2026 ([issue 51](../issues/51-aprovacao-na-linha-e-fim-da-fila-ao-omie.md)).
- **A produção da Unimed é só a parte da clínica.** O honorário vai da Unimed direto ao médico e não passa pela produção do ProDoctor. Os dados batem: o honorário médico no repasse (R$ 215 mil em set/2026) passa da produção da Unimed no mês (R$ 192 mil). Fonte: Yuri, 23/12/2026 ([issue 50](../issues/50-dre-caixa-e-competencia.md)).
- **No DRE por competência,** a produção da Unimed entra inteira como receita, e o repasse da Unimed fica fora: nem o honorário (quem paga é a Unimed) nem o desconto negativo (a parte da clínica já está na produção). Fonte: Yuri, 23/12/2026 (issue 50).

## O que os dados mostram (lido em 16/12/2026)

São fatos, não regras: confirme com o financeiro antes de transformar em regra.

- "Unimed - Consultas" e "Unimed - Procedimentos sem Pacote" somam 10.213 procedimentos e nenhuma linha de repasse no ProDoctor.
- Nos cadastros da Unidade Sabin (Juiz de Fora e Intercâmbio), todo repasse vem negativo e igual a menos a parte da clínica.
- Nos pacotes (Endoscópicos e Dermatológicos), o repasse é negativo ou zero. Vem zero quando a parte da clínica é zero.
- Nos internados, 14 linhas trazem o repasse igual à parte do médico, positivo, como num convênio comum.
- Em todo o histórico do Hub, os médicos receberam R$ 2,27 milhões da Unimed e a clínica, R$ 99 mil (issue 50, lido em 14/12/2026).

## Perguntas em aberto

- [ ] Por que "Consultas" e "Procedimentos sem Pacote" não têm nenhum repasse? A clínica recebe alguma parte dessas consultas?
- [ ] As 14 linhas positivas dos internados são repasse que a clínica paga ao médico, ou é erro de cadastro no ProDoctor?
- [ ] Como é calculado o deflator de produção, e em que mês ele entra?

## Onde está no código

- `src/repasse/montar-titulos.ts` (título pelo `valorRepassado`)
- `src/repasses/saldo.ts` (débito entre meses, por unidade)
- funções `partes_de_repasse` e `repasse_mensal_por_unidade` (o mesmo saldo no banco, para o título do Omie)
- migration `20261214155232_repasse_com_desconto.sql` (funções do banco)

## Histórico

- 14/12/2026 — repasse passa a ser desconto, com débito entre meses (issue 44).
- 17/12/2026 — débito por unidade e repasse mensal no Omie, vencendo no dia 20 do mês seguinte (issue 27).
- 17/12/2026 — o repasse só vai ao Omie aprovado, na linha da tabela de repasses (issue 51).
- 23/12/2026 — a produção da Unimed é só a parte da clínica; DRE por competência sem o repasse da Unimed (issue 50).
