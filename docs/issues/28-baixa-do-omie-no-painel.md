# 28 — Baixa do Omie no painel e nas contas

Status: ready-for-human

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
- [x] Num mês depois do corte, o realizado do painel é igual à soma das baixas do Omie das contas enviadas desse mês, por aba. (Coberto pelo teste SQL; os dois Omie ainda não têm título real.)
- [x] Os meses antes do corte não mudam.
- [x] Cada tipo de divergência acima abre uma pendência, uma só por conta.

## Resultado (2026-12-09)
- **Banco:** migration `20261209032611_baixa_do_omie.sql`. Teste: `supabase/tests/baixa_omie.sql`.
  - `omie_baixas`: a baixa de cada título, lida dos movimentos (`financas/mf`). A listagem de títulos do Omie não traz data nem valor pago.
  - `baixas_do_omie_das_contas()`: a regra única. Conta de título enviado, com vencimento a partir do corte do app, usa a baixa do Omie; as outras seguem o ProDoctor. O título agrupado espalha o valor pago na proporção de cada conta, e a maior leva o centavo.
  - `contas_do_resultado` (painel inteiro: resultado, 12 meses, categorias, cascata) e `contas_filtradas`/`listar_contas` (telas de contas) leem dela. `listar_contas` ganhou `baixa_pelo_omie`.
  - `definir_data_de_corte`: só dia 1, auditada. Tela: Cadastros → Omie, só para o admin.
  - `divergencias_de_baixa()`, dentro de `conferir_envios_do_omie`: `paga_no_prodoctor_aberta_no_omie` e `baixada_no_omie_aberta_no_prodoctor` (por conta), `valor_baixado_diferente` e `titulo_excluido_no_omie` (por título). Fecham sozinhas; resolvidas à mão, não reabrem enquanto a divergência for a mesma.
- **Código:** `src/conectores/omie/baixas.ts` lê os movimentos. O aviso do webhook de um título relê os movimentos dele, e a conferência roda depois de cada leitura de movimentos.
- **Tela de contas:** a situação mostra "pelo Omie" ou "pelo ProDoctor".

## Decisões e limites
- **A regra é pelo vencimento, como diz a issue.** Uma conta que vence depois do corte mas foi paga no ProDoctor antes dele sai do mês antigo e passa a esperar a baixa do Omie.
- **Baixa parcial conta como realizado pelo valor pago,** e abre a pendência de valor diferente.
- **Repasse gerado pelo Hub (issue 27) não entra no realizado:** ele não é conta do ProDoctor. A baixa dele fica em `omie_baixas`, pronta para quando o painel quiser contá-lo.
- **A confirmar com o primeiro título real:** se o Omie lista o título uma vez ou uma vez por baixa (o código aceita as duas formas) e se a data da baixa é `dDtPagamento` (hoje usada) ou `dDtCredito` (reserva).

## Falta para fechar
1. O admin definir a data de corte de cada app em Cadastros → Omie.
2. Conferir com o primeiro título baixado de verdade no Omie (data e valor em `omie_baixas`).

## Resultado 2026-12-21 — "pago em" e comprovante na linha (item 4.6 do plano pós-reunião)
- **Na linha:** conta e repasse enviados que já têm baixa no Omie mostram **Pago no Omie, em dd/mm/aaaa** (data de `omie_baixas`) e o link **Comprovante**. Em aberto, continua "No Omie".
- **Comprovante:** a rota `/omie/comprovante?chave=` lista os anexos do título no Omie (`geral/anexo`, `ListarAnexo`, tabela `conta-pagar` ou `conta-receber`), pega o mais recente e redireciona para o link de download (`ObterAnexo`, `cLinkDownload`). Fonte: documentação da API do Omie, `app.omie.com.br/api/v1/geral/anexo/`, lida em 21/12/2026.
  - O Hub não guarda o arquivo nem o link: o link do Omie expira (`dDtExpiracao`), então é pedido a cada clique. Por isso não há payload bruto gravado; a abertura vai para a auditoria (`comprovante_aberto`).
  - Só título que o Hub enviou (`omie_envios`, estado enviado), com a permissão da tela dona: `ver_repasse` para `HUB-RPM-…`, `ver_contas` para os outros.
  - Título sem anexo mostra "O título ainda não tem comprovante anexado no Omie."
- **Código:** `src/omie/comprovante.ts` (regras puras, testadas), `src/app/(hub)/omie/comprovante/route.ts`, `lerBaixas` em `src/omie/repositorio-do-envio.ts`.

**A confirmar com o primeiro título pago de verdade (janeiro de 2027):**
- se o `nId` do anexo é o código do título (`codigo_lancamento_omie`), como o Hub usa; a documentação não diz;
- se o financeiro anexa o comprovante no título do Omie, ou se o Omie Cash anexa sozinho.
