# Regras por convênio

Cada convênio tem regras próprias de faturamento, pagamento e repasse. Esta pasta guarda um documento por operadora, com os cadastros dela no ProDoctor.

## Quando consultar
Antes de qualquer mudança que mexa com convênio: receita, glosa, repasse, unidade, margem, DRE, indicadores, Omie ou cadastro de convênio.

1. Ache o documento da operadora no [índice](#índice). Um cadastro do ProDoctor está na tabela "Cadastros no ProDoctor" de uma operadora só.
2. Siga as **Regras confirmadas** do documento e as [regras gerais](#regras-gerais).
3. Se a mudança contraria uma regra confirmada, pare e pergunte ao usuário.
4. Se a mudança cria ou altera uma regra, atualize o documento no mesmo commit, com a fonte e a data, e acrescente uma linha no **Histórico**.

## Como escrever
- **Regra confirmada** tem fonte: quem decidiu (financeiro, gestão, reunião) e a data, ou a issue. Sem fonte, não é regra.
- **O que os dados mostram** é fato lido no banco, com a data da leitura. Só vira regra depois de confirmado.
- **Perguntas em aberto** são o que falta perguntar ao financeiro. Ao responder, a resposta vira regra e a pergunta é marcada.
- Nada de paciente (ADR-0005). Nome de médico só quando faz parte do nome do cadastro no ProDoctor.

## Regras gerais
Valem para todos os convênios, salvo regra própria no documento da operadora.

- **Unidade:** a unidade é a do cadastro do convênio, editável em Cadastros → Convênios. O preenchimento inicial leu o nome ("Unidade Sabin", "U Sabin" e variações vão para a Albert Sabin). Convênio novo sem a marca da Sabin nasce sem unidade e vira pendência. Sem unidade, aparece só na aba Todas. Fonte: [issue 13](../issues/13-unidade-pelo-convenio.md). Convênio ativo sem unidade avisa na Conferência até ganhar uma ou ser marcado "Não se aplica" (o que não é de nenhuma unidade); inativo não avisa. Os dois continuam só em Todas. Fonte: usuário, 30/12/2026.
- **Convênio da Sabin pago na Stella:** os convênios da Albert Sabin, exceto o CEDPlan, pagam na Stella Central (Unicred Matriz, Banco do Brasil, Bradesco, Caixa Econômica), que repassa à Sabin no dia 20 do mês seguinte ("Repasse Insumos e Honorários Unidade Sabin"); a filial paga os médicos da Sabin. No DRE, o recebimento de convênio da Sabin em conta que não é da Filial conta na Stella, e o repasse entre unidades entra nas duas abas e sai da aba Todas (no caixa) ou de todas as abas (na competência). Fonte: Yuri, 23/12/2026 ([issue 50](../issues/50-dre-caixa-e-competencia.md)).
- **Repasse:** o título de repasse é a soma do `valorRepassado` do ProDoctor, por médico e lote, arredondada uma vez. Nos convênios comuns é igual à parte do médico; na Unimed é o desconto. Fonte: [issue 44](../issues/44-desconto-da-unimed-no-repasse.md) e [ADR-0004](../adr/0004-valores-exatos-arredondamento-so-no-titulo.md).
- **Repasse no Omie:** um título por médico, por unidade e por mês, com o valor a pagar (os lotes do mês, já com os descontos, menos o débito anterior daquela unidade). Débito não vira título. Vence no dia 20 do mês seguinte. Fonte: Yuri, 17/12/2026 ([issue 27](../issues/27-repasse-vira-conta-a-pagar-no-omie.md)). Só vai ao Omie depois de aprovado por quem tem `aprovar_despesa`; a aprovação vale para o valor, os lotes e o recebedor aprovados, e qualquer mudança no ProDoctor pede nova aprovação. Fonte: decisão de 16/12/2026 ([issue 51](../issues/51-aprovacao-na-linha-e-fim-da-fila-ao-omie.md)).
- **Margem do convênio:** produção menos glosa menos a parte do médico (`valor_repassado_medico`), receba ele da clínica ou do convênio. Fonte: issue 44.
- **Taxa administrativa (provisório):** no extrato do repasse, o que sobra de valor − imposto − parte do médico aparece como "taxa administrativa". Em out/2026 foi perto de 10% em cerca de 340 das 1.224 linhas fora da Unimed, às vezes negativa. O ProDoctor não tem campo para ela. Fonte: decisão de rótulo de 16/12/2026 ([issue 49](../issues/49-extrato-por-procedimento-no-repasse.md)); o que ela é, de fato, fica para a reunião de 17/12/2026.
- **Glosa:** vem do ProDoctor e não é editada no Hub. O Hub não sobrescreve dado do ProDoctor: divergência vira pendência. Fonte: [issue 36](../issues/36-convenios.md) e CLAUDE.md.

## Fora desta pasta
Os 208 cadastros sem nenhum procedimento nem repasse desde dez/2025 (quase todos com prefixo "x" ou "z", inativos no ProDoctor) não têm documento. Se um voltar a ter produção, entra no documento da operadora dele, ou num novo.

## Índice
| Operadora | Documento | Regra própria confirmada |
|---|---|---|
| Unimed | [unimed.md](unimed.md) | sim |
| Particular | [particular.md](particular.md) | sim |
| Injetáveis (particular) | [injetaveis.md](injetaveis.md) | sim |
| SP Saúde Integrativa (particular) | [sp-saude-integrativa.md](sp-saude-integrativa.md) | não |
| Bradesco Saúde | [bradesco-saude.md](bradesco-saude.md) | não |
| Amil | [amil.md](amil.md) | não |
| Sabin Sinai | [sabin-sinai.md](sabin-sinai.md) | sim |
| Cassi | [cassi.md](cassi.md) | não |
| Saúde Caixa | [saude-caixa.md](saude-caixa.md) | não |
| Abertta Saúde | [abertta-saude.md](abertta-saude.md) | não |
| Cemig Saúde | [cemig-saude.md](cemig-saude.md) | não |
| CEDPlan | [cedplan.md](cedplan.md) | sim |
| Fundaffemg | [fundaffemg.md](fundaffemg.md) | não |
| Casembrapa | [casembrapa.md](casembrapa.md) | não |
| Saúde Petrobrás | [saude-petrobras.md](saude-petrobras.md) | não |
| Postal Saúde | [postal-saude.md](postal-saude.md) | não |
| Plasc | [plasc.md](plasc.md) | não |
| Saúde Servidor | [saude-servidor.md](saude-servidor.md) | não |
| Internados da Albert Sabin (outros convênios) | [internados-sabin.md](internados-sabin.md) | não |
| Mediservice | [mediservice.md](mediservice.md) | não |
| COOPSS | [coopss.md](coopss.md) | não |
| SulAmérica | [sulamerica.md](sulamerica.md) | não |
| Amagis Saúde | [amagis-saude.md](amagis-saude.md) | não |
| Fusex | [fusex.md](fusex.md) | não |
| Fundação Saúde Itaú | [fundacao-saude-itau.md](fundacao-saude-itau.md) | não |
| Telos | [telos.md](telos.md) | não |

## Modelo
```markdown
# <Operadora>

Última revisão: dd/mm/aaaa

## Cadastros no ProDoctor
| ID no Hub | Nome no ProDoctor | Unidade | Procedimentos | Período | Repasse |

## Regras confirmadas
- **<Regra em uma frase>.** <Detalhe>. Fonte: <quem>, dd/mm/aaaa (<issue>).

## O que os dados mostram (lido em dd/mm/aaaa)
- <Fato>.

## Perguntas em aberto
- [ ] <Pergunta>?

## Onde está no código
- `<arquivo>` (<o que faz>)

## Histórico
- dd/mm/aaaa — <o que mudou> (<issue>).
```
