-- Issue 51: o repasse só vai ao Omie aprovado, e a aprovação vale para a origem aprovada. Roda numa transação que
-- termina em TESTE_OK (tudo volta).
do $$
declare
  v_medico bigint;
  v_stella bigint;
  v_k text;
  v_t record;
  v_m record;
  v_mudou boolean;
  v_n integer;
begin
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  select a, x.tipo, x.codigo, 'Teste 51', x.dados::jsonb
    from unnest(array['stella', 'sabin']) a,
         (values ('categoria', '9.92.01',
                  '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
                 ('departamento', 'D51', '{"inativo":"N"}'),
                 ('conta_corrente', '51051', '{"inativo":"N","bloqueado":"N"}')) x(tipo, codigo, dados);
  perform public.definir_categoria_omie_do_item('stella', 'pagar', public.item_do_repasse(), '9.92.01', null);
  perform public.definir_categoria_omie_do_item('sabin', 'pagar', public.item_do_repasse(), '9.92.01', null);
  perform public.definir_departamento_da_unidade('stella', 'D51', null);
  perform public.definir_conta_corrente_da_unidade('stella', '51051', null);
  update public.omie_apps set data_de_corte = '2026-10-01';

  insert into public.profissionais (nome, eh_medico) values ('Teste Médico 51', true) returning id into v_medico;
  perform public.definir_pj_do_profissional(v_medico, '11222333000181', 'Clínica Teste 51 Ltda', null);
  select id into v_stella from public.convenios where unidade = 'stella' order by id limit 1;
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, profissional_id, data_repasse,
                                      linhas, total_exato, total_centavos, ativo)
  values ('STELLA_CENTRAL', '2027-01', 'T51', 'Teste Médico 51', v_medico, '2027-01-10', 1, 100, 10000, true);
  insert into public.repasses (empresa, codigo_local, conta, linha, mes, numero_repasse, data_repasse, data, profissional_id,
                               convenio_id, nome_profissional_origem, valor_repassado)
  values ('STELLA_CENTRAL', 'T51', 'C1', '1', '2027-01', 'T51', '2027-01-10', '2027-01-05', v_medico, v_stella, 'Teste Médico 51', 100);
  v_k := 'HUB-RPM-STELLA-' || v_medico || '-202701';

  -- Pronto em tudo, mas sem aprovação: bloqueado, e o envio recusaria.
  select * into v_t from public.fila_do_omie(array[v_k]);
  if v_t.bloqueios <> '{sem_aprovacao}' then raise exception 'repasse sem aprovação não bloqueou: %', v_t.bloqueios; end if;

  -- A tela do mês acha o título pelo médico.
  select * into v_m from public.repasses_do_mes_no_omie('2027-01') where chave = v_k;
  if v_m.profissional_id <> v_medico or v_m.valor <> 100 or v_m.decisao is not null then
    raise exception 'repasses do mês errado: %', row_to_json(v_m);
  end if;

  -- Valor diferente do que está no banco: recusa.
  begin
    perform public.registrar_aprovacao_omie(v_k, 'aprovado', 99, null, null);
    raise exception 'aprovou valor errado';
  exception when others then
    if sqlerrm not like 'O valor mudou%' then raise; end if;
  end;
  -- Devolver sem motivo: recusa.
  begin
    perform public.registrar_aprovacao_omie(v_k, 'devolvido', 100, '  ', null);
    raise exception 'devolveu sem motivo';
  exception when others then
    if sqlerrm not like 'Escreva o motivo%' then raise; end if;
  end;

  -- Devolvido: continua bloqueado, com o motivo na tela e na auditoria.
  perform public.registrar_aprovacao_omie(v_k, 'devolvido', 100, 'Conferir o lote T51', null);
  select * into v_t from public.fila_do_omie(array[v_k]);
  if v_t.bloqueios <> '{devolvido}' then raise exception 'devolvido: %', v_t.bloqueios; end if;
  select * into v_m from public.repasses_do_mes_no_omie('2027-01') where chave = v_k;
  if v_m.decisao <> 'devolvido' or v_m.motivo <> 'Conferir o lote T51' then raise exception 'decisão na tela: %', row_to_json(v_m); end if;

  -- Aprovado: livre. Aprovar de novo não grava outra vez.
  v_mudou := public.registrar_aprovacao_omie(v_k, 'aprovado', 100, null, null);
  if not v_mudou then raise exception 'aprovação não gravou'; end if;
  select * into v_t from public.fila_do_omie(array[v_k]);
  if v_t.bloqueios <> '{}' then raise exception 'aprovado ainda bloqueado: %', v_t.bloqueios; end if;
  if public.registrar_aprovacao_omie(v_k, 'aprovado', 100, null, null) then raise exception 'aprovou duas vezes'; end if;
  select count(*) into v_n from public.auditoria where entidade_id = v_k and acao in ('repasse_aprovado', 'repasse_devolvido');
  if v_n <> 2 then raise exception 'auditoria da aprovação: %', v_n; end if;

  -- O ProDoctor muda o mês: a aprovação não vale para o valor novo.
  update public.repasses set valor_repassado = 120 where codigo_local = 'T51';
  update public.titulos_repasse set total_exato = 120, total_centavos = 12000 where numero_repasse = 'T51' and nome_profissional_origem = 'Teste Médico 51';
  select * into v_t from public.fila_do_omie(array[v_k]);
  if v_t.valor <> 120 or v_t.bloqueios <> '{sem_aprovacao}' then raise exception 'mudança não pediu nova aprovação: %', row_to_json(v_t); end if;

  -- Enviado depois de aprovado: some da fila e não aparece bloqueado como se faltasse algo.
  perform public.registrar_aprovacao_omie(v_k, 'aprovado', 120, null, null);
  select * into v_t from public.fila_do_omie(array[v_k]);
  perform public.registrar_envio_omie(v_t.chave, 'stella', 'pagar', 'repasse', v_t.contas, v_t.origem, '{"x":1}', '900051', null, null, null);
  select * into v_m from public.repasses_do_mes_no_omie('2027-01') where chave = v_k;
  if v_m.situacao <> 'enviado' or v_m.bloqueios <> '{}' then raise exception 'enviado: %', row_to_json(v_m); end if;

  -- Taxa de cartão e conta a receber não passam por aprovação (a conta a pagar em aberto passa: envio_omie.sql).
  begin
    perform public.registrar_aprovacao_omie((select f.chave from public.fila_do_omie() f where f.tipo = 'taxa_de_cartao' or f.natureza = 'receber' limit 1), 'aprovado', 1, null, null);
    raise exception 'aprovou o que não passa por aprovação';
  exception when others then
    if sqlerrm not like 'Este título não passa por aprovação%' and sqlerrm not like 'Um dos títulos%' then raise; end if;
  end;

  raise exception 'TESTE_OK';
end $$;
