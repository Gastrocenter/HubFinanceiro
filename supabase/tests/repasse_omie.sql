-- Issue 27: repasse médico vira conta a pagar no Omie, um título por médico, unidade e mês (17/12/2026). Roda numa
-- transação que termina em TESTE_OK (tudo volta).
do $$
declare
  v_medico bigint;
  v_titulo bigint;
  v_stella bigint;
  v_sabin bigint;
  v_t record;
  v_s record;
  v_n integer;
  v_soma numeric;
  v_conta bigint;
  v_chave_conta text;
  v_pend bigint;
  v_k_stella text;
  v_k_sabin text;
  v_t2 bigint;
begin
  -- De-para de teste completo nos dois apps, com data de corte.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  select a, x.tipo, x.codigo, 'Teste 27', x.dados::jsonb
    from unnest(array['stella', 'sabin']) a,
         (values ('categoria', '9.92.01',
                  '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
                 ('departamento', 'D27', '{"inativo":"N"}'),
                 ('conta_corrente', '27027', '{"inativo":"N","bloqueado":"N"}')) x(tipo, codigo, dados);
  perform public.definir_categoria_omie_do_item('stella', 'pagar', public.item_do_repasse(), '9.92.01', null);
  perform public.definir_categoria_omie_do_item('sabin', 'pagar', public.item_do_repasse(), '9.92.01', null);
  perform public.definir_departamento_da_unidade('stella', 'D27', null);
  perform public.definir_departamento_da_unidade('sabin', 'D27', null);
  perform public.definir_conta_corrente_da_unidade('stella', '27027', null);
  perform public.definir_conta_corrente_da_unidade('sabin', '27027', null);
  update public.omie_apps set data_de_corte = '2026-10-01';

  -- Um lote de um médico com procedimentos das duas unidades. As partes exatas (100,005 e 50,005) arredondadas uma a
  -- uma dariam 150,02; o lote arredondado é 150,01.
  insert into public.profissionais (nome, eh_medico) values ('Teste Médico 27', true) returning id into v_medico;
  select id into v_stella from public.convenios where unidade = 'stella' order by id limit 1;
  select id into v_sabin from public.convenios where unidade = 'sabin' order by id limit 1;
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, profissional_id, data_repasse,
                                      linhas, total_exato, total_centavos, ativo)
  values ('STELLA_CENTRAL', '2027-01', 'T27', 'Teste Médico 27', v_medico, '2027-01-10', 3, 150.01, 15001, true)
  returning id into v_titulo;
  insert into public.repasses (empresa, codigo_local, conta, linha, mes, numero_repasse, data_repasse, data, profissional_id,
                               convenio_id, nome_profissional_origem, valor_repassado)
  values ('STELLA_CENTRAL', 'T27', 'C1', '1', '2027-01', 'T27', '2027-01-10', '2027-01-05', v_medico, v_stella, 'Teste Médico 27', 60.002),
         ('STELLA_CENTRAL', 'T27', 'C1', '2', '2027-01', 'T27', '2027-01-10', '2027-01-05', v_medico, v_stella, 'Teste Médico 27', 40.003),
         ('STELLA_CENTRAL', 'T27', 'C2', '1', '2027-01', 'T27', '2027-01-10', '2027-01-05', v_medico, v_sabin, 'Teste Médico 27', 50.005);

  v_k_stella := 'HUB-RPM-STELLA-' || v_medico || '-202701';
  v_k_sabin := 'HUB-RPM-SABIN-' || v_medico || '-202701';

  -- Dois títulos, um por app, que somam o lote ao centavo; vencimento é o dia 20 do mês seguinte.
  select * into v_t from public.titulos_do_omie() where chave = v_k_stella;
  select * into v_s from public.titulos_do_omie() where chave = v_k_sabin;
  if v_t.chave is null or v_s.chave is null then raise exception 'o mês não gerou os dois títulos'; end if;
  if v_t.app <> 'stella' or v_s.app <> 'sabin' or v_t.tipo <> 'repasse' or v_t.natureza <> 'pagar' then
    raise exception 'contas do repasse erradas: % / %', row_to_json(v_t), row_to_json(v_s);
  end if;
  if v_t.valor + v_s.valor <> 150.01 then raise exception 'as partes não somam o lote: % + %', v_t.valor, v_s.valor; end if;
  if v_t.valor <> 100.00 or v_s.valor <> 50.01 then raise exception 'centavo na parte errada: % / %', v_t.valor, v_s.valor; end if;
  if v_t.vencimento <> '2027-02-20' or v_t.contas <> '{}' or v_t.numeros <> '{T27}' or v_t.origem ->> 'mes' <> '2027-01' then
    raise exception 'vencimento, lote ou mês errado: %', row_to_json(v_t);
  end if;

  -- Desconto da Unimed na Sabin maior que a parte dela: a Sabin não tem título no mês e a Stella não é abatida.
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, profissional_id, data_repasse,
                                      linhas, total_exato, total_centavos, ativo)
  values ('STELLA_CENTRAL', '2027-01', 'T28', 'Teste Médico 27', v_medico, '2027-01-20', 1, -80, -8000, true)
  returning id into v_t2;
  insert into public.repasses (empresa, codigo_local, conta, linha, mes, numero_repasse, data_repasse, data, profissional_id,
                               convenio_id, nome_profissional_origem, valor_repassado)
  values ('STELLA_CENTRAL', 'T28', 'C3', '1', '2027-01', 'T28', '2027-01-20', '2027-01-06', v_medico, v_sabin, 'Teste Médico 27', -80);
  if exists (select 1 from public.titulos_do_omie() where chave = v_k_sabin) then
    raise exception 'débito da Sabin virou título';
  end if;
  if (select valor from public.titulos_do_omie() where chave = v_k_stella) <> 100.00 then
    raise exception 'o débito da Sabin abateu a Stella';
  end if;
  -- No mês seguinte o débito de 29,99 abate o repasse da Sabin, e a origem guarda o débito.
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, profissional_id, data_repasse,
                                      linhas, total_exato, total_centavos, ativo)
  values ('STELLA_CENTRAL', '2027-02', 'T29', 'Teste Médico 27', v_medico, '2027-02-10', 1, 40, 4000, true);
  insert into public.repasses (empresa, codigo_local, conta, linha, mes, numero_repasse, data_repasse, data, profissional_id,
                               convenio_id, nome_profissional_origem, valor_repassado)
  values ('STELLA_CENTRAL', 'T29', 'C4', '1', '2027-02', 'T29', '2027-02-10', '2027-02-02', v_medico, v_sabin, 'Teste Médico 27', 40);
  select * into v_s from public.titulos_do_omie() where chave = 'HUB-RPM-SABIN-' || v_medico || '-202702';
  if v_s.valor is distinct from 10.01 or v_s.origem ->> 'anterior' <> '-2999' or v_s.vencimento <> '2027-03-20' then
    raise exception 'débito da Sabin não abateu o mês seguinte: %', row_to_json(v_s);
  end if;
  delete from public.repasses where numero_repasse in ('T28', 'T29') and codigo_local in ('T28', 'T29');
  delete from public.titulos_repasse where numero_repasse in ('T28', 'T29') and nome_profissional_origem = 'Teste Médico 27';
  select * into v_t from public.titulos_do_omie() where chave = v_k_stella;

  if v_t.codigo_categoria <> '9.92.01' or v_t.codigo_departamento <> 'D27' or v_t.id_conta_corrente <> '27027' then
    raise exception 'de-para errado no repasse: %', row_to_json(v_t);
  end if;

  -- Médico sem CNPJ: bloqueada na fila, com o motivo.
  if not exists (select 1 from public.fila_do_omie(array[v_k_stella]) f where f.bloqueios = '{medico_sem_pj,sem_aprovacao}') then
    raise exception 'médico sem PJ não ficou bloqueado: %', v_t.bloqueios;
  end if;

  -- Com o PJ: pronta, o fornecedor é a razão social com o CNPJ do Hub.
  perform public.definir_pj_do_profissional(v_medico, '11222333000181', 'Clínica Teste 27 Ltda', null);
  select * into v_t from public.fila_do_omie(array[v_k_stella]);
  if v_t.bloqueios <> '{sem_aprovacao}' then raise exception 'repasse com PJ bloqueado por outra coisa: %', v_t.bloqueios; end if;
  if v_t.cliente_nome <> 'Clínica Teste 27 Ltda' or v_t.cliente_documento <> '11222333000181'
     or v_t.cliente_integracao <> 'HUB-MEDICO-' || v_medico or not v_t.cliente_a_criar then
    raise exception 'fornecedor do repasse errado: %', row_to_json(v_t);
  end if;
  -- O CNPJ pode ser de um grupo (EquipeDoc): a origem diz de qual médico é o repasse.
  if v_t.origem ->> 'medico' is distinct from (select nome from public.profissionais where id = v_medico) then
    raise exception 'repasse sem o nome do médico: %', v_t.origem;
  end if;

  -- Pessoa física (issue 47): o CPF vai ao cadastro, acha o que já existe e sai mascarado na origem.
  perform public.definir_pj_do_profissional(v_medico, '52998224725', 'Teste Médico 27', null);
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  values ('stella', 'cliente', '2728', 'Teste Médico 27', '{"cnpj_cpf":"529.982.247-25"}');
  select * into v_t from public.fila_do_omie(array[v_k_stella]);
  if v_t.bloqueios <> '{sem_aprovacao}' or v_t.cliente_documento <> '52998224725' or v_t.cliente_codigo_omie is distinct from '2728'
     or v_t.cliente_a_criar or v_t.origem ->> 'cliente' not like '%(***.982.247-**)' then
    raise exception 'repasse para CPF errado: %', row_to_json(v_t);
  end if;
  perform public.definir_pj_do_profissional(v_medico, '11222333000181', 'Clínica Teste 27 Ltda', null);

  -- Cadastro com o mesmo CNPJ já no Omie: o título vai nele, sem criar outro.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  values ('stella', 'cliente', '2727', 'Clínica Teste 27', '{"cnpj_cpf":"11.222.333/0001-81"}');
  select * into v_t from public.fila_do_omie(array[v_k_stella]);
  if v_t.cliente_codigo_omie is distinct from '2727' or v_t.cliente_a_criar then
    raise exception 'não usou o cadastro do Omie com o mesmo CNPJ: %', row_to_json(v_t);
  end if;

  -- Enviado: sai da fila sem conta do ProDoctor; o mês alterado volta como "mudou" com o antes e o depois.
  perform public.registrar_envio_omie(v_t.chave, 'stella', 'pagar', 'repasse', v_t.contas, v_t.origem, '{"x":1}', '900027',
                                      null, null, null);
  if exists (select 1 from public.fila_do_omie(array[v_t.chave])) then raise exception 'repasse enviado continuou na fila'; end if;
  update public.repasses set valor_repassado = 70.002 where codigo_local = 'T27' and conta = 'C1' and linha = '1';
  select * into v_t from public.fila_do_omie(array[v_t.chave]);
  if v_t.situacao is distinct from 'mudou' or v_t.enviado ->> 'valor' = v_t.origem ->> 'valor' then
    raise exception 'lote alterado não voltou como mudou: %', row_to_json(v_t);
  end if;
  -- Lote que sumiu do ProDoctor: só dá para cancelar, e as contas vêm vazias, não nulas.
  update public.titulos_repasse set ativo = false where id = v_titulo;
  select * into v_t from public.titulos_do_omie() where chave = v_k_stella;
  if v_t.bloqueios <> '{saiu_do_prodoctor}' or v_t.contas is distinct from '{}'::bigint[] then
    raise exception 'repasse que sumiu: %', row_to_json(v_t);
  end if;

  -- Sem data de corte o repasse não entra.
  update public.titulos_repasse set ativo = true where id = v_titulo;
  update public.omie_apps set data_de_corte = null;
  if exists (select 1 from public.titulos_do_omie() where chave = v_k_sabin) then
    raise exception 'repasse entrou sem data de corte';
  end if;
  update public.omie_apps set data_de_corte = '2026-10-01';

  -- Repasse lançado à mão: uma conta a pagar com "repasse" no item, do nome de um médico com repasse no mesmo mês.
  select m.id, m.chave into v_conta, v_chave_conta from public.repasses_lancados_a_mao() m order by m.id limit 1;
  if v_conta is not null then
    if exists (select 1 from public.titulos_do_omie() t where v_conta = any (t.contas)) then
      raise exception 'repasse lançado à mão foi para a fila';
    end if;
    delete from public.pendencias where tipo = 'repasse_lancado_a_mao';
    perform public.conferir_envios_do_omie();
    perform public.conferir_envios_do_omie();
    select count(*), min(id) into v_n, v_pend from public.pendencias
     where tipo = 'repasse_lancado_a_mao' and referencia = v_chave_conta and estado = 'aberta';
    if v_n <> 1 then raise exception 'pendência do repasse lançado à mão: %', v_n; end if;
    -- Resolver à mão: não é o mesmo repasse, a conta volta para a fila e a pendência não reabre.
    perform public.resolver_pendencia(v_pend, null, 'Conferido: é outro repasse');
    if not exists (select 1 from public.titulos_do_omie() t where v_conta = any (t.contas)) then
      raise exception 'a conta aceita não voltou para a fila';
    end if;
    perform public.conferir_envios_do_omie();
    if exists (select 1 from public.pendencias where tipo = 'repasse_lancado_a_mao' and referencia = v_chave_conta
                                                 and estado = 'aberta') then
      raise exception 'a pendência do repasse reabriu';
    end if;
  else
    raise notice 'sem repasse lançado à mão nos dados para testar a pendência';
  end if;

  raise exception 'TESTE_OK';
end $$;
