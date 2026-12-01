# 28 — Baixa do Omie no painel e nas contas

Status: ready-for-agent

**Tipo:** AFK + verificação manual · **Depende de:** 24, 26 · **Origem:** ADR-0006

## Contexto
O Omie faz a baixa e a conciliação com o banco, e o resultado volta para o Hub. A partir da data de corte de cada app, o "realizado" do Hub passa a ser a baixa do Omie, que é a confirmada pelo banco. Antes do corte, nada muda.

## O que construir
- **Data de corte por app:** sempre o primeiro dia de um mês, para um mês não ficar dividido entre duas fontes. É cadastrada pelo admin e vai para a auditoria.
- **Realizado:** para as contas enviadas, com vencimento a partir do corte, o painel e as telas de contas usam a data e o valor da baixa no Omie.
  - Isso vale para o resultado do mês, o gráfico de 12 meses, as categorias e a cascata (issues 16 a 18).
  - Uma função só no banco decide a fonte de cada conta, para todas as telas lerem da mesma regra.
  - O título agrupado de taxa de cartão espalha a baixa para as contas que o compõem.
- **Divergências, que viram pendência na conferência:**
  - paga no ProDoctor, em aberto no Omie;
  - baixada no Omie, em aberto no ProDoctor;
  - valor baixado diferente do valor da conta;
  - título excluído no Omie.
- **Tela de contas:** mostra a origem da baixa de cada conta (ProDoctor ou Omie).

## Critérios de aceite
- [ ] Num mês depois do corte, o realizado do painel é igual à soma das baixas do Omie das contas enviadas desse mês, por aba.
- [ ] Os meses antes do corte não mudam.
- [ ] Cada tipo de divergência acima abre uma pendência, uma só por conta.
