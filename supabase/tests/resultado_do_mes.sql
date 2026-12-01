-- Teste da issue 16: resultado_do_mes classifica (realizado, a vencer, vencido), marca o que fica fora do destaque e
-- soma exato por aba. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  v numeric;
  v_mao numeric;
  v_funcao numeric;
begin
  -- Mês fictício, "hoje" = 15/07/1999. Grupos: 1.01 = receber (Stella), 1.02 = pagar (Stella), 2.02 = pagar (Sabin), 0 = caixa.
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_efetivacao, data_vencimento,
                                           situacao, credito_valor, credito_valor_efetivacao, debito_valor, debito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa)
  values
    ('TESTE_R16', '1', 'A', '1999-07', '1999-07-01', '1999-07-03', '1999-07-03', 'RECEBIDA', 1000, 1000.10, null, null, '1.01.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'B', '1999-07', '1999-07-01', '1999-07-04', '1999-07-04', 'PAGA', null, null, 400, 400.05, '1.02.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'C', '1999-07', '1999-07-01', '1999-07-05', '1999-07-05', 'PAGA', null, null, 50, 50, '2.02.01.001', 'Item Teste (SABIN)'),
    ('TESTE_R16', '1', 'D', '1999-07', '1999-07-01', null, '1999-07-20', 'RECEBER', 300, null, null, null, '1.01.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'E', '1999-07', '1999-07-01', null, '1999-07-15', 'PAGAR', null, null, 500, null, '1.02.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'F', '1999-07', '1999-07-01', null, '1999-07-10', 'RECEBER', 70, null, null, null, '1.01.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'G', '1999-07', '1999-07-01', null, '1999-08-02', 'PAGAR', null, null, 999, null, '1.02.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'H', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'PAGA', null, null, 220300, 220300, '1.02.09.001', 'Transf (STELLA)'),
    ('TESTE_R16', '1', 'I', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'RECEBIDA', 777, 777, null, null, '0.01.01.001', 'Abertura de Caixa'),
    ('TESTE_R16', '1', 'J', '1999-07', '1999-07-01', '1999-06-30', '1999-07-08', 'PAGA', null, null, 33, 33, '1.02.01.001', 'Item Teste (STELLA)'),
    -- Venceu em junho e segue em aberto: é vencido em julho também (glossário: vencimento antes de hoje).
    ('TESTE_R16', '1', 'K', '1999-06', '1999-06-01', null, '1999-06-20', 'RECEBER', 15, null, null, null, '1.01.01.001', 'Item Teste (STELLA)'),
    ('TESTE_R16', '1', 'L', '1999-07', '1999-07-01', null, '1999-07-09', 'PAGAR', null, null, 44, null, '1.02.10.001', 'Investimentos em Equipamentos (STELLA)');

  -- Classes e valores (a conta efetivada usa o valor efetivado; a aberta, o valor da conta).
  select total::numeric into v from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where natureza = 'receber' and classe = 'realizado' and motivo is null;
  if v is distinct from 1000.10 then falhas := falhas || ' RECEBIDO_' || coalesce(v::text, 'nulo'); end if;
  select total::numeric into v from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where natureza = 'pagar' and classe = 'realizado' and motivo is null;
  if v is distinct from 450.05 then falhas := falhas || ' PAGO_' || coalesce(v::text, 'nulo'); end if; -- J foi paga em junho: fora
  -- Vence hoje = a vencer; antes de hoje = vencido; fora do mês (G) não entra.
  select total::numeric into v from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where natureza = 'pagar' and classe = 'a_vencer';
  if v is distinct from 500 then falhas := falhas || ' A_PAGAR_' || coalesce(v::text, 'nulo'); end if;
  select total::numeric into v from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where natureza = 'receber' and classe = 'vencido';
  if v is distinct from 85 then falhas := falhas || ' VENCIDO_' || coalesce(v::text, 'nulo'); end if;
  -- Em junho (visto de hoje = 15/07), o vencido de junho é só a K; o de julho não entra.
  select total::numeric into v from public.resultado_do_mes('1999-06', 'todas', '1999-07-15') where natureza = 'receber' and classe = 'vencido';
  if v is distinct from 15 then falhas := falhas || ' VENCIDO_JUNHO_' || coalesce(v::text, 'nulo'); end if;
  -- Investimento: fora do destaque, marcado como abaixo da linha pelo banco; Transferência não.
  if not exists (select 1 from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where motivo = 'Investimento' and abaixo_da_linha and total::numeric = 44) then
    falhas := falhas || ' INVESTIMENTO_ABAIXO_DA_LINHA';
  end if;
  if exists (select 1 from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where motivo = 'Transferência' and abaixo_da_linha) then
    falhas := falhas || ' TRANSFERENCIA_ABAIXO_DA_LINHA';
  end if;
  -- Fora do destaque, com o motivo.
  if not exists (select 1 from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where motivo = 'Transferência' and total::numeric = 220300) then
    falhas := falhas || ' SEM_TRANSFERENCIA';
  end if;
  if not exists (select 1 from public.resultado_do_mes('1999-07', 'todas', '1999-07-15') where motivo = 'Abertura e fechamento de caixa' and total::numeric = 777) then
    falhas := falhas || ' SEM_RAIZ_0';
  end if;
  -- Aba: Sabin só tem a conta C; Stella não tem a C.
  select coalesce(sum(total::numeric), 0) into v from public.resultado_do_mes('1999-07', 'sabin', '1999-07-15');
  if v <> 50 then falhas := falhas || ' ABA_SABIN_' || v; end if;
  if exists (select 1 from public.resultado_do_mes('1999-07', 'stella', '1999-07-15') where natureza = 'pagar' and classe = 'realizado' and motivo is null and total::numeric <> 400.05) then
    falhas := falhas || ' ABA_STELLA';
  end if;
  begin
    perform public.resultado_do_mes('1999-07', 'xyz', '1999-07-15');
    falhas := falhas || ' ACEITOU_ABA_INVALIDA';
  exception when others then null;
  end;

  -- Realizado de out/2026 na aba Todas: a função contra a soma à mão na tabela, com as mesmas exclusões.
  select coalesce(sum(case when natureza = 'receber' then total::numeric else -total::numeric end), 0) into v_funcao
    from public.resultado_do_mes('2026-10', 'todas') where classe = 'realizado' and motivo is null;
  select coalesce(sum(case when c.situacao = 'RECEBIDA' then coalesce(c.credito_valor_efetivacao, 0) + coalesce(c.debito_valor_efetivacao, 0)
                           else -(coalesce(c.credito_valor_efetivacao, 0) + coalesce(c.debito_valor_efetivacao, 0)) end), 0)
    into v_mao
    from public.contas_pagar_receber c
   where c.visto_na_ultima_sync and c.empresa <> 'TESTE_R16' and c.situacao in ('PAGA', 'RECEBIDA')
     and c.data_efetivacao between '2026-10-01' and '2026-10-31'
     and split_part(btrim(c.grupo_receita_despesa), '.', 1) <> '0'
     and public.item_sem_unidade(c.nome_grupo_receita_despesa) not in (
       select ci.item from public.categoria_do_item ci join public.categorias cat on cat.id = ci.categoria_id
        where cat.nome in ('Transferência', 'Transição de sistema', 'Investimento', 'Retirada')
          and ci.natureza = public.natureza_do_plano(c.grupo_receita_despesa));
  if v_funcao is distinct from v_mao then falhas := falhas || ' OUT_2026_FUNCAO_' || v_funcao || '_MAO_' || v_mao; end if;

  if falhas <> '' then raise exception 'TESTE_FALHOU:%', falhas; end if;
  raise exception 'TESTE_OK (realizado out/2026 = %)', v_funcao;
end;
$$;
