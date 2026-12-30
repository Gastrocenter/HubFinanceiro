---
status: accepted
---
# O Hub comanda o Omie: o ProDoctor é a fonte, o usuário envia e o Omie devolve a baixa

As atendentes e o administrativo continuam usando o ProDoctor, que segue sendo a fonte de tudo: produção, contas a pagar e a receber e o repasse calculado. O Omie entra como registro do dinheiro, operado pelo financeiro e lido pela contabilidade. O Hub fica entre os dois e comanda a operação: lê o ProDoctor, e o usuário do Hub decide o que vai para o Omie. Nada é enviado sozinho. O Omie faz a baixa e a conciliação bancária e devolve o resultado ao Hub, que passa a usar essa baixa como o realizado. Este ADR completa o ADR-0003, que continua valendo: o Omie só entra depois da validação do Hub (issue 09), e a escrita fica atrás de uma chave liga/desliga. Decidido com o usuário em 01/12/2026.

> **Alterado em 26/12/2026 ([ADR-0010](0010-envio-automatico-ao-omie.md)):** o envio pode ser automático, por app, e a aprovação da conta a pagar do ProDoctor passará a ser do pagamento, depois do envio. Alterado de novo em 30/12/2026: a conta a pagar continua aprovada antes de ir, mas vai sozinha depois de aprovada; e a conta é paga com a baixa do Omie ou a do ProDoctor, em qualquer mês.

> **Alterado em 26/12/2026 ([ADR-0009](0009-conciliacao-bancaria-no-hub.md)):** a conciliação bancária passa a ser feita no Hub, com o extrato lido do Omie. A baixa continua no Omie.

## Decisões

- **Um app do Omie por unidade:** um para a Stella Central (com a TNI, raiz 3 do plano) e um para a Albert Sabin. A ligação entre unidade e app fica num cadastro, então outro CNPJ entra sem mudar o desenho.
- **Começo limpo:** os dois apps começam vazios. O plano de categorias é da contabilidade, montado a partir da lista do Hub, e entra antes do primeiro lançamento, porque depois o Omie não deixa reorganizar. O Hub liga as categorias dele às do Omie (de-para).
- **Data de corte por app,** sempre no primeiro dia de um mês. O Omie começa com o saldo inicial do banco, sem o histórico já pago. A partir do corte, o realizado do Hub vem da baixa do Omie; antes dele, da situação no ProDoctor.
- **Vai para o Omie:** todas as contas a pagar e a receber do ProDoctor, menos três tipos:
  - abertura e fechamento de caixa (raiz 0);
  - transferências entre contas, que são feitas no próprio Omie;
  - transição de sistema.

  Investimento e Retirada vão.
- **Repasse:** a conta a pagar do repasse é gerada pelo Hub a partir do relatório de repasses do ProDoctor, porque as contas do ProDoctor quase não o trazem.
  - Um lote com as duas unidades vira uma conta por app, cada uma com a sua parte.
  - O vencimento é a data do repasse.
  - O repasse lançado à mão nas contas do ProDoctor vira pendência, para não ir em dobro.
- **Paciente:** a receita de particular vai num cliente genérico por app, "Paciente particular", sem nome nem CPF (ADR-0005).
- **Taxa de cartão:** vai num título por dia e por unidade. O Hub guarda quais contas compõem cada título.
- **Aprovação no Hub** (decidido com o usuário em 21/12/2026): a conta a pagar em aberto só vai ao Omie depois que uma pessoa com a permissão de aprovar a aprova no Hub, na linha ou marcando várias de uma vez. Aprovar e enviar são passos separados. A taxa de cartão, a conta a receber e a conta já paga no ProDoctor vão sem aprovação. Se o ProDoctor mudar a conta aprovada (valor, vencimento, unidade, item ou fornecedor), ela volta a esperar aprovação. O repasse já passava por aprovação (issue 51). Isso substitui a proposta de que a conta do ProDoctor nascesse aprovada, que não chegou a ser confirmada.
- **Envio:** uma conta só pode ser enviada com unidade e com a categoria do Omie ligada. Fornecedor ou cliente que ainda não existe no Omie é criado no mesmo envio, com aviso. Repasse só vai com CNPJ e razão social do médico PJ cadastrados no Hub.
- **Mudanças:** se o ProDoctor altera ou exclui uma conta já enviada, o Hub não muda o Omie sozinho. A conta volta para a fila com o antes e o depois, e o usuário reenvia ou cancela. Se o título já tiver baixa no Omie, vira pendência. Divergência de baixa entre o ProDoctor e o Omie também vira pendência.
- **Idempotência:** todo título e todo cadastro levam uma chave de origem própria (`codigo_lancamento_integracao`, `codigo_cliente_integracao`), então reenviar nunca duplica.

## Consequences

- O ProDoctor nunca recebe escrita do Hub (não há API para isso). A baixa marcada no ProDoctor depois do corte serve só para conferência.
- **Conta já paga no ProDoctor também vai, a partir do corte** (confirmado com o usuário em 21/12/2026). Antes do corte, a conta paga no ProDoctor não vai. A partir dele, vai paga ou não, e a baixa é feita no Omie. A pergunta veio porque a maior parte das contas termina marcada como paga no ProDoctor. Em novembro de 2026, sem contar as que ficam fora do Omie, foram 72% das contas a pagar comuns, 96% das taxas de cartão, 90% das contas a receber comuns e 98% das receitas de paciente. Deixar essas contas de fora tiraria quase tudo do Omie, e o realizado e a conciliação bancária não fechariam. Se a conta está paga no ProDoctor e em aberto no Omie, o Hub abre uma pendência.
- O webhook do Omie só avisa que algo mudou; o Hub busca o registro em seguida. Uma varredura diária pela data de alteração cobre o que o webhook perder.
- As credenciais de cada app ficam como segredo da Vercel, como as do ProDoctor.
- Os CNPJs de cada unidade e o tratamento da taxa de cartão (título agrupado ou diferença na baixa do recebimento) ainda dependem da gestão e da contabilidade. O desenho aceita as duas respostas.
