# Hub Financeiro Gastrocenter

Sistema central que une os dados do ProDoctor (e, depois, do Omie), aplica as regras financeiras da clínica e substitui as planilhas de rateio, repasse e conferência.

## Fontes e sistemas

**Hub**:
O sistema que estamos construindo. É dono das regras (repasse, rateio, DRE) e arbitra divergências.
_Avoid_: Painel, sistema novo

**ProDoctor**:
Sistema de gestão clínica e fonte operacional dos dados (atendimentos, procedimentos, faturas, repasses). Só leitura para o Hub.
_Avoid_: PD (exceto na chave de idempotência)

**Omie**:
ERP financeiro/contábil contratado e ainda não usado. Entra depois da validação do Hub como registro do dinheiro: recebe do Hub o que o usuário enviar e devolve a baixa (ADR-0006). O extrato bancário é lido do Omie ou, fora da Omie.CASH, importado de um arquivo do banco; a conciliação é feita no Hub (ADR-0009).
_Avoid_: ERP

**App do Omie**:
Cada empresa no Omie, com credenciais próprias. Há um por unidade: Stella Central (com a TNI) e Albert Sabin.
_Avoid_: Conta Omie, instância

**Fila do Omie**:
As contas do ProDoctor e os repasses que ainda não foram enviados ao Omie ou que mudaram depois do envio. Vai pelo usuário com a permissão "enviar ao Omie" ou, na conta a receber, pelo envio automático.

**Envio automático**:
A chave, por app do Omie, que manda a conta pronta ao Omie depois de cada sincronização do ProDoctor, sem ninguém clicar. A conta vencida fica de fora (ADR-0010).
_Avoid_: Integração automática

**Data de corte**:
O primeiro dia do mês a partir do qual um app do Omie é a fonte da baixa no Hub. Antes dela, vale a situação no ProDoctor.
_Avoid_: Go-live, virada

**Payload bruto**:
A resposta original de uma API guardada sem alteração, para permitir reprocessar quando a regra mudar.
_Avoid_: Cache, dump

## Estrutura da clínica

**Empresa**:
Cada CNPJ do grupo, com sua própria chave de API do ProDoctor.
_Avoid_: Cliente, tenant

**Unidade**:
Clínica física do grupo: Stella Central (com a TNI dentro) ou Albert Sabin. Todo dado do ProDoctor vem do mesmo local, Stella Central. Por isso, nas contas, a unidade sai da raiz do código do plano e, na receita e no repasse, do convênio (ver Unidade do convênio).
_Avoid_: Filial, local

**Unidade do convênio**:
A unidade a que um convênio pertence, preenchida pelo sufixo do nome ("Unidade Sabin", "U Sabin") e corrigida à mão em Cadastros. Convênio ativo sem unidade vira pendência "a revisar", até ganhar uma ou ser marcado "Não se aplica" (o que paga direto ao médico, por exemplo).

**Profissional**:
Pessoa cadastrada como "usuário" no ProDoctor (médico, técnico, funcionário). O ProDoctor não diz quem é médico.
_Avoid_: Usuário (no Hub, usuário é quem faz login)

**Médico**:
Profissional com formação médica. A marcação é feita no Hub, com sugestão pela especialidade do ProDoctor. Nem todo profissional que recebe repasse é médico (ex.: nutricionista).
_Avoid_: Usuário, executante

**Especialidade**:
Especialidade do profissional como o ProDoctor registra nos procedimentos (ex.: "Médico endoscopista", "Nutricionista em geral").

**Usuário do Hub**:
Pessoa com login no Hub, com um ou mais perfis.
_Avoid_: Usuário do ProDoctor, operador

**Código de origem**:
Identificador de um cadastro dentro de uma conta do ProDoctor. Só é único por empresa.
_Avoid_: ID, código

**Convênio**:
Operadora de plano de saúde que paga pelos procedimentos de seus beneficiários.
_Avoid_: Plano, operadora

**Centro de custo**:
Dimensão de acúmulo de receita e custo. Na Fase 1 é o par médico + unidade.

## Receita e repasse

**Fatura**:
Cobrança agrupada enviada a um convênio, com valor a receber e situação.
_Avoid_: Nota

**Recebível**:
Valor que a clínica tem a receber, originado de um procedimento faturado, vinculado a um centro de custo.
_Avoid_: Receita (receita é o conceito contábil, recebível é o registro)

**Repasse**:
Valor devido ao profissional (médico ou não) pela produção, por regra de percentual ou valor fixo, com composição bruto, imposto e líquido.
_Avoid_: Comissão, pagamento do médico

**Desconto do repasse**:
A parte da clínica no honorário que o convênio pagou direto ao médico. Só acontece na Unimed (todos os convênios dela). O lote entra negativo e abate o repasse dos outros convênios.
_Avoid_: Glosa, estorno

**Débito do repasse**:
O que sobra quando o desconto passa do repasse do médico no mês. Fica para os meses seguintes, até ele ter o que receber. Soma as duas unidades.
_Avoid_: Saldo negativo, adiantamento

**Glosa**:
Recusa ou redução de pagamento pelo convênio, que obriga a ajustar o repasse provisionado.
_Avoid_: Desconto

**Repasse provisionado**:
Repasse calculado mas ainda não pago, que só se torna devido depois que o convênio paga.

## Controle

**Pendência**:
Divergência ou anomalia que o Hub não resolve sozinho (registro excluído no ProDoctor, glosa, de-para ausente, sincronização falha) e que exige decisão humana.
_Avoid_: Erro, alerta

**De-para**:
Correspondência entre (empresa, tipo, código de origem) e uma entidade do Hub (unidade, profissional, convênio).
_Avoid_: Mapeamento

**A revisar**:
Estado de um cadastro novo até alguém confirmá-lo na tela de de-para. É um tipo de pendência.

**Alçada**:
Limite de permissão para lançar, aprovar ou pagar, separável por usuário e tipo de despesa.

**Perfil restrito**:
Perfil com acesso a dados sensíveis como folha e salário individual.

**Rateio**:
Divisão de uma despesa entre centros de custo, registrada já dividida.

**Categoria**:
Agrupamento do Hub para os itens do plano de receitas e despesas do ProDoctor (ex.: Imposto, Pessoal, Repasse de honorário médico), ligado ao item sem o sufixo da unidade.
_Avoid_: Grupo (grupo é a divisão do ProDoctor)

## Dashboard e resultado

**Dashboard**:
A tela que analisa o mês: junta o antigo Painel e os Indicadores (issue 54). Mostra e leva para a tela dona; não aprova, não envia, não cadastra.
_Avoid_: Painel, Indicadores (telas antigas)

**Resultado realizado**:
Contas a receber recebidas menos contas a pagar pagas no período, sem Transferência, raiz 0 e Transição de sistema. Investimento e Retirada ficam abaixo da linha.
_Avoid_: Lucro, receita

**Resultado previsto**:
Resultado realizado mais o que ainda vence até o fim do período e está em aberto. Não inclui o vencido em aberto. No Dashboard aparece como **Posição financeira** (decidido em 23/12/2026): o Hub não lê saldo bancário, então a posição é o previsto do mês, não o saldo das contas correntes.

**Posição financeira**:
O nome do resultado previsto no topo do Dashboard. Não é saldo bancário.
_Avoid_: Saldo, caixa disponível

**Vencido em aberto**:
Conta em aberto com vencimento antes de hoje (fuso de São Paulo), de qualquer mês até o fim do período. Fica fora do resultado previsto; no Dashboard aparece só como risco, dentro da posição financeira, com link para as vencidas em Contas.
_Avoid_: Atrasado, inadimplência

**Sobra de caixa**:
Resultado operacional menos Investimento e Retirada; o último degrau da cascata do resultado.

**DRE por competência**:
O DRE com a receita (produção líquida) e o repasse dos honorários médicos no mês do atendimento, e as outras contas no mês da inclusão, pagas ou não. O padrão do DRE continua sendo o caixa (pago ou recebido no mês). Sem o "Pagto Direto para o Médico", sem o repasse da Unimed e sem o repasse entre unidades (issue 50, 23/12/2026).
_Avoid_: DRE contábil

**Repasse entre unidades**:
O que a Stella Central paga à Albert Sabin no dia 20 do mês seguinte ("Repasse Insumos e Honorários Unidade Sabin") pelos convênios da Sabin que pagaram na Stella (todos, menos o CEDPlan). No DRE de caixa, conta como receita da Sabin e custo da Stella e sai da visão de todas as unidades; na competência, sai de todas as abas. O recebimento do convênio em conta da Stella conta na Stella (issue 50, 23/12/2026).
_Avoid_: Transferência (que é entre contas e fica fora do resultado)

**Mês parcial (competência)**:
Mês a menos de três meses de hoje com procedimento ainda sem repasse, nos convênios em que a clínica paga o médico. O DRE mostra quantos faltam e não estima o resto.

**Mês de comparação**:
Mês contra o qual cada número mostra a variação. Por padrão é o mês anterior ao período; o usuário pode escolher outro.

**Variação**:
Diferença de um número contra o mês de comparação, em reais e em percentual ("+8% (+R$ 74,07) vs out 2026"). Sem dado no mês comparado, fica "—"; com o comparado em zero, só o percentual fica "—". No mês em andamento, é parcial.

**Mês conferido**:
Mês cujos números já foram validados contra a planilha do financeiro. Mês sem essa marcação mostra o selo "não conferido com a planilha".
