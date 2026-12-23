# Particular

Última revisão: 16/12/2026

## Cadastros no ProDoctor

| ID no Hub | Nome no ProDoctor | Unidade | Procedimentos | Período | Repasse |
|---|---|---|---|---|---|
| 60 | Particular -  PIX | Stella Central | 1.711 | dez/2025 a dez/2026 | parte do médico |
| 54 | Particular - Cartão de Crédito | Stella Central | 1.377 | dez/2025 a dez/2026 | parte do médico |
| 57 | Particular -  Dinheiro | Stella Central | 95 | set/2026 a dez/2026 | parte do médico |
| 55 | Particular - Cartão de Débito | Stella Central | 40 | dez/2025 a dez/2026 | parte do médico |
| 64 | Particular - U Sabin | Albert Sabin | 3 | abr/2026 a out/2026 | nenhum |
| 68 | Particular - U Sabin PIX | Albert Sabin | 404 | dez/2025 a dez/2026 | parte do médico |
| 65 | Particular - U Sabin Cartão de Crédito | Albert Sabin | 339 | dez/2025 a dez/2026 | parte do médico |
| 66 | Particular - U Sabin Cartão de Débito | Albert Sabin | 109 | dez/2025 a dez/2026 | parte do médico |
| 67 | Particular - U Sabin Dinheiro | Albert Sabin | 24 | out/2026 a dez/2026 | parte do médico |
| 59 | Particular - Médicos (Pagto Direto para o Médico) | sem unidade | 1.916 | dez/2025 a dez/2026 | nenhum |
| 58 | Particular - Médicos Desconto (Pagto Direto para o Médico) | sem unidade | 762 | dez/2025 a dez/2026 | nenhum |
| 294 | zSUS - Particular  (Dinheiro/Pix) | sem unidade | 3 | set/2026 a set/2026 | parte do médico |
| 292 | zSUS - Particular (Cartão de Crédito) | sem unidade | 2 | set/2026 a set/2026 | parte do médico |
| 218 | zAssociação dos Aposentados - Particular (Cartão de Crédito) | sem unidade | 2 | set/2026 a set/2026 | parte do médico |
| 220 | zAssociação dos Aposentados - Particular  (Dinheiro/Pix) | sem unidade | 1 | set/2026 a set/2026 | parte do médico |

Procedimentos desde dez/2025. "Repasse": como o `valorRepassado` do ProDoctor vem nesse cadastro.

## Regras confirmadas

- **Paciente particular não vai com nome ao Omie.** O título sai para o cadastro "Paciente particular". Fonte: [ADR-0005](../adr/0005-sem-dados-de-paciente-no-modelo-e-expurgo-do-bruto.md).
- **A taxa de cartão vai ao Omie somada por dia e unidade**, para a "Operadora de cartão". Fonte: [issue 26](../issues/26-fila-e-envio-ao-omie.md).

## O que os dados mostram (lido em 16/12/2026)

São fatos, não regras: confirme com o financeiro antes de transformar em regra.

- "Particular - Médicos (Pagto Direto para o Médico)" e "Particular - Médicos Desconto (Pagto Direto para o Médico)" somam 2.678 procedimentos de 26 profissionais, sem unidade e sem repasse no ProDoctor.
- Nos outros cadastros, o repasse é a parte do médico, como num convênio comum.
- Há glosa lançada em particular, o que é estranho: "Particular - U Sabin Cartão de Débito" (R$ 9.410,00 de R$ 11.361,25) e "Particular - Cartão de Débito" (R$ 5.176,00 de R$ 7.023,40).
- "zSUS - Particular" e "zAssociação dos Aposentados - Particular" estão marcados como inativos (prefixo z), mas tiveram procedimentos em set/2026.

## Perguntas em aberto

- [ ] A produção "Pagto Direto para o Médico" é só do médico? Ainda sem resposta (23/12/2026). Enquanto isso, o DRE por competência ([issue 50](../issues/50-dre-caixa-e-competencia.md)) a deixa fora da receita, com aviso na tela.
- [ ] Glosa em particular pago no débito é desconto dado ao paciente ou erro de lançamento?
- [ ] Os cadastros com prefixo z que voltaram a ter produção devem ser reativados ou corrigidos no ProDoctor?

## Onde está no código

- `src/cadastros/unidade-do-convenio.ts` (unidade pelo nome)
- função `titulos_do_omie` (cliente e taxa de cartão)

## Histórico

- 16/12/2026 — documento criado com os dados do Hub.
