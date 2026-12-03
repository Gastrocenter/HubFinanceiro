# 37 — Repasse médico no layout do finora

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 07, 15 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O repasse do finora (`js/pages/repasses.js`) mostra o mês em quatro blocos: devido, pago, a pagar e a fechar. Embaixo vem uma linha por médico e unidade, com o demonstrativo de cada um. A tela de repasses do Hub tem os títulos e os totais, mas não diz o que já foi pago.

## O que construir
Na tela `/repasses`, no mês e na aba:
- **Blocos:**
  - **devido:** o total dos títulos do mês;
  - **pago e a pagar:** pela conta a pagar ligada ao título (`num_repasse` em `contas_pagar_receber`), que diz se ela foi efetivada;
  - **sem conta:** título sem conta a pagar no ProDoctor.
- **Tabela por médico e unidade:** procedimentos, valor devido, pago, a pagar e uma etiqueta de situação (pago, a pagar, sem conta).
- **Demonstrativo:** o detalhe dos procedimentos de um médico no mês, em CSV, sem paciente. A base já está nas linhas de `repasses`.
- **Exportar:** CSV da tabela.

## Fora
- **"Fechar repasses" e "Pagar":** viram o envio do repasse ao Omie como conta a pagar (issue 27). Até lá, o botão abre a conta a pagar no Hub.

## A verificar ao começar
- Quantos títulos têm conta a pagar com o mesmo `num_repasse`, e se a ligação é de um para um. Se não for, o pago é somado pelo `num_repasse` e a diferença aparece.

## Critérios de aceite
- [ ] Devido é igual ao total da tela de repasses de hoje.
- [ ] Pago mais a pagar mais sem conta é igual ao devido.
- [ ] O demonstrativo de um médico soma o mesmo que a linha dele.

## Atualização de 03/12/2026 ([planilhas da clínica](../specs/planilhas-da-clinica.md), D5 e Q3)
- **O que foi verificado:** nenhuma conta a pagar do ProDoctor traz o `num_repasse`, então todo título aparece como "sem conta". A tela explica isso.
- **Como a clínica fecha o repasse:** numa planilha mensal, com o repasse do ProDoctor mais o repasse manual ou complementar, menos o valor negativo e as despesas Equipedoc. A planilha também guarda a data em que foi pago e se o relatório foi emitido e enviado.
- **Decisão:** o Hub continua mostrando só o que vem do ProDoctor. O fechamento fica na planilha até o repasse ir para o Omie (issue 27), que é de onde o "pago" virá.
