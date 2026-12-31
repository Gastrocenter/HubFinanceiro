-- Teste da importação de extrato (issue 56). Termina em erro de propósito (rollback).
-- Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  v_id bigint;
  v_outra bigint;
  v_n integer;
  v_linha bigint;
  v_movs jsonb := '[{"codigo":"ARQ-1","data":"2026-11-05","valor":"-18.50","historico":"TARIFA","documento":null},
                    {"codigo":"ARQ-2","data":"2026-11-06","valor":"100.10","historico":"RENDIMENTO","documento":"12"}]';
begin
  insert into public.omie_registros (app, tipo, codigo_omie, dados) values
    ('stella', 'conta_corrente', 'TESTE_BANCO', '{"codigo_banco":"001"}'),
    ('stella', 'conta_corrente', 'TESTE_CASH', '{"codigo_banco":"450"}'),
    ('stella', 'conta_corrente', 'TESTE_OMIE', '{"codigo_banco":"237"}');

  v_id := public.importar_extrato('stella', 'TESTE_BANCO', 'ofx', '2026-11-05', '2026-11-06', 1500.75, v_movs, null);
  if (select sum(valor) from public.extrato_linhas where ultima_leitura = v_id) is distinct from 81.60 then falhas := falhas || ' SOMA'; end if;
  if (select fonte || saldo_atual::text from public.extrato_leituras where id = v_id) is distinct from 'arquivo1500.75' then falhas := falhas || ' LEITURA'; end if;

  -- O mesmo movimento de novo: recusa e não deixa leitura pela metade.
  begin
    perform public.importar_extrato('stella', 'TESTE_BANCO', 'ofx', '2026-11-05', '2026-11-06', null, v_movs, null);
    falhas := falhas || ' REPETIU';
  exception when raise_exception then
    if sqlerrm not like '%mudou enquanto%' then falhas := falhas || ' REPETIR:' || sqlerrm; end if;
  end;
  select count(*) into v_n from public.extrato_leituras where conta_corrente = 'TESTE_BANCO';
  if v_n <> 1 then falhas := falhas || ' LEITURAS_' || v_n; end if;

  begin
    perform public.importar_extrato('stella', 'TESTE_CASH', 'csv', '2026-11-05', '2026-11-06', null, v_movs, null);
    falhas := falhas || ' CASH_ACEITOU';
  exception when raise_exception then
    if sqlerrm not like '%Omie.CASH%' then falhas := falhas || ' CASH:' || sqlerrm; end if;
  end;

  insert into public.extrato_leituras (app, conta_corrente, de, ate, pedido, payload)
  values ('stella', 'TESTE_OMIE', '2026-11-01', '2026-11-30', '{}', '{}') returning id into v_outra;
  begin
    perform public.importar_extrato('stella', 'TESTE_OMIE', 'csv', '2026-11-05', '2026-11-06', null, v_movs, null);
    falhas := falhas || ' DUAS_FONTES';
  exception when raise_exception then
    if sqlerrm not like '%já recebe%' then falhas := falhas || ' FONTES:' || sqlerrm; end if;
  end;
  begin
    perform public.desfazer_importacao(v_outra, null);
    falhas := falhas || ' DESFEZ_OMIE';
  exception when raise_exception then null;
  end;

  -- Com linha resolvida não desfaz; sem ela, apaga as linhas e a leitura.
  select id into v_linha from public.extrato_linhas where codigo_omie = 'ARQ-1' and conta_corrente = 'TESTE_BANCO';
  perform public.ignorar_linha(v_linha, 'teste', null);
  begin
    perform public.desfazer_importacao(v_id, null);
    falhas := falhas || ' DESFEZ_RESOLVIDA';
  exception when raise_exception then
    if sqlerrm not like '%já conciliadas ou ignoradas (1)%' then falhas := falhas || ' DESFAZER:' || sqlerrm; end if;
  end;
  perform public.desfazer_conciliacao(v_linha, null);
  v_n := public.desfazer_importacao(v_id, null);
  if v_n <> 2 then falhas := falhas || ' APAGOU_' || v_n; end if;
  if exists (select 1 from public.extrato_linhas where conta_corrente = 'TESTE_BANCO')
     or exists (select 1 from public.extrato_leituras where id = v_id) then falhas := falhas || ' SOBROU'; end if;
  select count(*) into v_n from public.auditoria where acao in ('extrato_importado', 'importacao_do_extrato_desfeita') and entidade_id = v_id::text;
  if v_n <> 2 then falhas := falhas || ' AUDITORIA_' || v_n; end if;

  if falhas = '' then raise exception 'TESTE_OK'; else raise exception 'TESTE_FALHOU:%', falhas; end if;
end;
$$;
