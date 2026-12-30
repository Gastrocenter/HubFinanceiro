-- Conta corrente do Omie por natureza (issue 57). Rode numa transação desfeita: termina em TESTE_OK.
do $$
begin
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  values ('stella', 'conta_corrente', 'T-PAGAR', 'Teste pagar', '{}'), ('stella', 'conta_corrente', 'T-RECEBER', 'Teste receber', '{}');
  if not public.definir_conta_corrente_da_unidade('stella', 'T-PAGAR', null, 'pagar') then raise exception 'não gravou a de pagar'; end if;
  if not public.definir_conta_corrente_da_unidade('stella', 'T-RECEBER', null, 'receber') then raise exception 'não gravou a de receber'; end if;
  if public.definir_conta_corrente_da_unidade('stella', 'T-RECEBER', null, 'receber') then raise exception 'regravou a mesma'; end if;
  begin
    perform public.definir_conta_corrente_da_unidade('stella', 'T-PAGAR', null, 'x');
    raise exception 'aceitou natureza inválida';
  exception when others then if sqlerrm not like 'natureza inválida%' then raise; end if;
  end;

  if exists (select 1 from public.titulos_do_omie() t
              where t.unidade = 'stella' and t.id_conta_corrente is distinct from case t.natureza when 'pagar' then 'T-PAGAR' else 'T-RECEBER' end) then
    raise exception 'título com a conta da outra natureza';
  end if;
  if (select count(distinct t.natureza) from public.titulos_do_omie() t where t.unidade = 'stella') <> 2 then
    raise exception 'faltou título de uma das naturezas para testar';
  end if;

  -- Sem a conta de receber, só as contas a receber ficam bloqueadas.
  perform public.definir_conta_corrente_da_unidade('stella', null, null, 'receber');
  if exists (select 1 from public.fila_do_omie() f where f.unidade = 'stella' and f.natureza = 'pagar' and 'conta_corrente' = any (f.bloqueios))
     or not exists (select 1 from public.fila_do_omie() f where f.unidade = 'stella' and f.natureza = 'receber' and 'conta_corrente' = any (f.bloqueios)) then
    raise exception 'a falta da conta de receber não separou as naturezas';
  end if;
  raise exception 'TESTE_OK';
end $$;
