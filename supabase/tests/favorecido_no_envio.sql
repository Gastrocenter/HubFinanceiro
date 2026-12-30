-- Pix ou conta do fornecedor no envio ao Omie (issue 57). Rode numa transação desfeita: termina em TESTE_OK.
do $$
declare
  t record;
  p record;
  v_f jsonb;
  v_chave text;
  v_n integer;
begin
  if not public.conta_do_omie_cash('stella', '1850076672') or public.conta_do_omie_cash('stella', '1850076610') then
    raise exception 'não reconheceu a Omie.CASH';
  end if;
  perform public.definir_conta_corrente_da_unidade('stella', '1850076672', null, 'pagar');

  -- A fila e a tabela de contas procuram o mesmo cadastro.
  select count(*) into v_n
    from public.titulos_do_omie() x
    join public.contas_pagar_receber c on c.id = x.contas[1]
   where x.tipo = 'conta' and x.natureza = 'pagar' and x.app is not null and x.situacao <> 'enviado'
     and public.favorecido_no_omie(x.app, x.cliente_codigo_omie, x.cliente_integracao)
         is distinct from public.favorecido_da_conta(x.app, c.tipo_cliente_fornecedor, nullif(btrim(c.cliente_fornecedor), ''));
  if v_n > 0 then raise exception 'fila e tabela divergem em % contas', v_n; end if;

  select x.* into t from public.titulos_do_omie() x
   where x.unidade = 'stella' and x.tipo = 'conta' and x.natureza = 'pagar' and x.situacao = 'nova' and x.bloqueios = '{sem_aprovacao}'
     and x.cliente_codigo_omie is not null
     and not exists (select 1 from public.contas_pagar_receber c where c.id = any (x.contas) and c.situacao = 'PAGA')
   order by x.chave limit 1;
  if t.chave is null then raise exception 'sem conta para testar'; end if;
  v_chave := t.chave;

  -- Sem Pix nem conta: avisa, deixa aprovar e o título vai sem os dados.
  update public.omie_registros r set dados = r.dados - 'dadosBancarios' where r.app = 'stella' and r.tipo = 'cliente' and r.codigo_omie = t.cliente_codigo_omie;
  select * into p from public.prontidao_omie_das_contas(t.contas);
  if not p.sem_favorecido then raise exception 'não avisou a falta'; end if;
  perform public.registrar_aprovacoes_omie(array[v_chave], array[t.valor], 'aprovado', null, null);
  if public.favorecido_do_titulo(v_chave, t.app, t.cliente_codigo_omie, t.cliente_integracao, '1850076672', t.contas) is not null then
    raise exception 'inventou favorecido';
  end if;
  if (select x.bloqueios from public.fila_do_omie(array[v_chave]) x) <> '{}' then raise exception 'sem Pix bloqueou'; end if;

  -- Preencheram o Pix depois: volta a esperar, na fila, na tabela e no envio.
  update public.omie_registros r set dados = r.dados || '{"dadosBancarios":{"cChavePix":"a@b.com"}}' where r.app = 'stella' and r.tipo = 'cliente' and r.codigo_omie = t.cliente_codigo_omie;
  if (select x.bloqueios from public.fila_do_omie(array[v_chave]) x) <> '{sem_aprovacao}' then raise exception 'Pix novo não pediu aprovação'; end if;
  select * into p from public.prontidao_omie_das_contas(t.contas);
  if p.sem_favorecido or p.aprovacao <> 'esperando' then raise exception 'tabela errada: %', row_to_json(p); end if;
  begin
    perform public.favorecido_do_titulo(v_chave, t.app, t.cliente_codigo_omie, t.cliente_integracao, '1850076672', t.contas);
    raise exception 'enviou com Pix trocado';
  exception when raise_exception then if sqlerrm not like 'O Pix ou a conta%' then raise; end if;
  end;

  -- Aprovada de novo: vai com o Pix, só pela Omie.CASH.
  if public.registrar_aprovacoes_omie(array[v_chave], array[t.valor], 'aprovado', null, null) <> 1 then raise exception 'não regravou a aprovação'; end if;
  v_f := public.favorecido_do_titulo(v_chave, t.app, t.cliente_codigo_omie, t.cliente_integracao, '1850076672', t.contas);
  if v_f <> '{"forma":"pix","chave":"a@b.com"}' then raise exception 'Pix errado'; end if;
  if public.favorecido_do_titulo(v_chave, t.app, t.cliente_codigo_omie, t.cliente_integracao, '1850076610', t.contas) is not null then
    raise exception 'mandou Pix fora da Omie.CASH';
  end if;
  if (select x.aprovacao from public.prontidao_omie_das_contas(t.contas) x) <> 'aprovada' then raise exception 'tabela não mostra aprovada'; end if;

  -- Já paga no ProDoctor: sem os dados.
  update public.contas_pagar_receber set situacao = 'PAGA' where id = any (t.contas);
  if public.favorecido_do_titulo(v_chave, t.app, t.cliente_codigo_omie, t.cliente_integracao, '1850076672', t.contas) is not null then
    raise exception 'mandou Pix de conta paga';
  end if;
  raise exception 'TESTE_OK';
end $$;
