-- Teste das issues 17 e 18: realizado_por_mes e realizado_por_categoria leem as mesmas exclusões do resultado
-- (contas_do_resultado) e fecham com ele. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  v numeric;
  v2 numeric;
  m text;
begin
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_efetivacao, data_vencimento,
                                           situacao, credito_valor, credito_valor_efetivacao, debito_valor, debito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa)
  values
    ('TESTE_P17', '1', 'A', '1999-07', '1999-07-01', '1999-07-03', '1999-07-03', 'RECEBIDA', 1000, 1000.10, null, null, '1.01.01.001', 'Item Teste (STELLA)'),
    ('TESTE_P17', '1', 'B', '1999-07', '1999-07-01', '1999-07-04', '1999-07-04', 'PAGA', null, null, 400, 400.05, '1.02.01.001', 'Item Teste (STELLA)'),
    ('TESTE_P17', '1', 'C', '1999-07', '1999-07-01', '1999-07-05', '1999-07-05', 'PAGA', null, null, 50, 50, '2.02.01.001', 'Item Teste (SABIN)'),
    ('TESTE_P17', '1', 'H', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'PAGA', null, null, 220300, 220300, '1.02.09.001', 'Transf (STELLA)'),
    ('TESTE_P17', '1', 'I', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'RECEBIDA', 777, 777, null, null, '0.01.01.001', 'Abertura de Caixa'),
    ('TESTE_P17', '1', 'L', '1999-07', '1999-07-01', '1999-07-09', '1999-07-09', 'PAGA', null, null, 44, 44, '1.02.10.001', 'Investimentos em Equipamentos (STELLA)'),
    ('TESTE_P17', '1', 'M', '1999-06', '1999-06-01', '1999-06-10', '1999-06-10', 'RECEBIDA', 5, 5, null, null, '1.01.01.001', 'Item Teste (STELLA)');

  -- Por mês: só o operacional, por unidade da conta.
  select sum(total::numeric) into v from public.realizado_por_mes('todas', '1999-07', '1999-07') where natureza = 'pagar';
  if v is distinct from 450.05 then falhas := falhas || ' MES_PAGO_' || coalesce(v::text, 'nulo'); end if;
  select total::numeric into v from public.realizado_por_mes('todas', '1999-07', '1999-07') where natureza = 'pagar' and unidade = 'sabin';
  if v is distinct from 50 then falhas := falhas || ' MES_SABIN_' || coalesce(v::text, 'nulo'); end if;
  select string_agg(distinct mes, ',') into m from public.realizado_por_mes('todas', '1999-06', '1999-07');
  if m is distinct from '1999-06,1999-07' then falhas := falhas || ' MESES_' || coalesce(m, 'nulo'); end if;

  -- Por categoria: sem Transferência nem caixa; Investimento marcado abaixo da linha.
  if exists (select 1 from public.realizado_por_categoria('1999-07', 'todas') where categoria_slug in ('transferencia')) then
    falhas := falhas || ' CATEGORIA_COM_TRANSFERENCIA';
  end if;
  if not exists (select 1 from public.realizado_por_categoria('1999-07', 'todas') where categoria_slug = 'investimento' and abaixo_da_linha and total::numeric = 44) then
    falhas := falhas || ' INVESTIMENTO';
  end if;
  if not exists (select 1 from public.realizado_por_categoria('1999-07', 'todas') where categoria_slug = 'sem-categoria' and natureza = 'pagar' and total::numeric = 450.05) then
    falhas := falhas || ' SEM_CATEGORIA';
  end if;
  begin
    perform public.realizado_por_mes('todas', '1999-07', '1999-06');
    falhas := falhas || ' ACEITOU_PERIODO_INVERTIDO';
  exception when others then null;
  end;

  -- Out/2026: as categorias de despesa operacionais somam o pago do resultado; as de receita, o recebido; e o mês do
  -- gráfico também.
  select sum(total::numeric) into v from public.realizado_por_categoria('2026-10', 'todas') where natureza = 'pagar' and not abaixo_da_linha;
  select total::numeric into v2 from public.resultado_do_mes('2026-10', 'todas') where natureza = 'pagar' and classe = 'realizado' and motivo is null;
  if v is distinct from v2 then falhas := falhas || ' OUT_PAGO_' || v || '_' || v2; end if;
  select sum(total::numeric) into v from public.realizado_por_mes('todas', '2026-10', '2026-10') where natureza = 'pagar';
  if v is distinct from v2 then falhas := falhas || ' OUT_MES_PAGO_' || v || '_' || v2; end if;
  select sum(total::numeric) into v from public.realizado_por_categoria('2026-10', 'todas') where natureza = 'receber' and not abaixo_da_linha;
  select total::numeric into v2 from public.resultado_do_mes('2026-10', 'todas') where natureza = 'receber' and classe = 'realizado' and motivo is null;
  if v is distinct from v2 then falhas := falhas || ' OUT_RECEBIDO_' || v || '_' || v2; end if;

  if falhas <> '' then raise exception 'TESTE_FALHOU:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
