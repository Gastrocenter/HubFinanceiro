-- Conta excluída no Omie volta a poder ser enviada (issue 57). Rode numa transação desfeita: termina em TESTE_OK.
do $$
declare
  p public.omie_envios;
  r public.omie_envios;
  v text;
begin
  -- Os que já foram excluídos de verdade voltam a "enviado" e aprovados, só para o teste.
  update public.omie_registros x set excluido = false
    from public.omie_envios e where e.excluido_em is not null and x.app = e.app and x.tipo = 'conta_' || e.natureza and x.codigo_omie = e.codigo_omie;
  insert into public.omie_aprovacoes (chave, decisao, origem)
  select e.chave, 'aprovado', e.origem from public.omie_envios e
   where e.excluido_em is not null and exists (select 1 from public.omie_aprovacoes a where a.chave = e.chave);
  update public.omie_envios set estado = 'enviado', excluido_em = null where estado = 'pendente' and excluido_em is not null;

  select e.* into p from public.omie_envios e where e.estado = 'enviado' and e.natureza = 'pagar' and e.tipo = 'conta'
     and exists (select 1 from public.omie_aprovacoes a where a.chave = e.chave)
     and exists (select 1 from public.omie_registros x where x.app = e.app and x.tipo = 'conta_pagar' and x.codigo_omie = e.codigo_omie)
   order by e.id desc limit 1;
  select e.* into r from public.omie_envios e where e.estado = 'enviado' and e.natureza = 'receber'
     and exists (select 1 from public.omie_registros x where x.app = e.app and x.tipo = 'conta_receber' and x.codigo_omie = e.codigo_omie)
   order by e.id desc limit 1;
  if p.id is null or r.id is null then raise exception 'sem envio a pagar aprovado e a receber para testar'; end if;

  update public.omie_registros set excluido = true where codigo_omie in (p.codigo_omie, r.codigo_omie) and tipo like 'conta_%';
  perform public.conferir_envios_do_omie();
  if (select count(*) from public.omie_envios where id in (p.id, r.id) and estado = 'pendente' and excluido_em is not null) <> 2 then
    raise exception 'os excluídos não foram soltos';
  end if;
  if exists (select 1 from public.pendencias where tipo = 'titulo_excluido_no_omie' and estado = 'aberta' and referencia in (p.chave, r.chave)) then
    raise exception 'ficou pendência aberta';
  end if;
  if public.soltar_excluidos_do_omie() <> 0 then raise exception 'soltou duas vezes'; end if;

  if not exists (select 1 from public.fila_do_omie(array[p.chave]) f where 'devolvido' = any (f.bloqueios) or 'sem_aprovacao' = any (f.bloqueios)) then
    raise exception 'a conta a pagar não voltou para aprovação';
  end if;
  select f.situacao into v from public.fila_do_omie(array[r.chave]) f;
  if v is distinct from 'erro' then raise exception 'a conta a receber não voltou para a fila: %', v; end if;
  if exists (select 1 from public.prontos_para_o_automatico() x where x.chave in (p.chave, r.chave)) then
    raise exception 'o automático reenviaria o que foi excluído';
  end if;

  -- Aprovada de novo, sai do bloqueio; e o reenvio volta a valer, com o código novo.
  perform public.registrar_aprovacoes_omie(array[p.chave], (select array_agg(f.valor) from public.fila_do_omie(array[p.chave]) f), 'aprovado', null, null);
  if exists (select 1 from public.fila_do_omie(array[p.chave]) f where cardinality(f.bloqueios) > 0) then raise exception 'aprovada de novo e bloqueada'; end if;
  perform public.registrar_envio_omie(p.chave, p.app, p.natureza, p.tipo,
    (select array_agg(conta_id) from public.omie_envio_contas where envio_id = p.id), p.origem, '{}', '999999999999', null, '{}', null);
  if public.soltar_excluidos_do_omie() <> 0 or (select estado from public.omie_envios where id = p.id) <> 'enviado' then
    raise exception 'o reenvio não valeu';
  end if;
  raise exception 'TESTE_OK';
end $$;
