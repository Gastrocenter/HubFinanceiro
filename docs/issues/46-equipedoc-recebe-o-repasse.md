# 46 — O repasse dos médicos da EquipeDoc é pago à EquipeDoc

Status: ready-for-human

**Tipo:** AFK · **Depende de:** 25, 27 · **Origem:** pedido da gestão em 14/12/2026

## Decisões
- O CNPJ e a razão social de cada médico do grupo, no Hub, são os da EquipeDoc. Vários médicos podem ter o mesmo CNPJ: não há cadastro de grupo.
- A conta bancária fica no cadastro da EquipeDoc no Omie (`M001`), que já existe nos dois apps. O envio acha esse cadastro pelo CNPJ e não cria outro.
- O título diz de qual médico é, na fila e na observação, como pede a planilha de cadastros da clínica ("lançar contra a EquipeDoc e informar o nome do médico na observação").
- Os médicos do grupo são os da tabela "Médicos Equipedoc" da planilha de repasses (aba 202610).

## Limites
- As despesas Equipedoc e o repasse manual continuam na planilha.
- As contas do ProDoctor em nome da EquipeDoc com "repasse" no item passam a casar com esses médicos e abrem a pendência "repasse lançado à mão": é a proteção contra pagar em dobro.

## Critérios de aceite
- [x] O título leva o nome do médico na observação.
- [x] CNPJ ligado aos 18 médicos do grupo em produção.
- [ ] Migration `repasse_com_desconto` aplicada (é ela que traz o nome do médico).
