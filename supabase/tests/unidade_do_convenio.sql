-- Teste da issue 13: unidade do convênio, a pendência de convênio sem unidade e as abas na receita e nos repasses.
-- Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  n integer;
  t record;
  v_stella bigint;
  v_sabin bigint;
  v_sinai bigint;
  v_dp_sinai bigint;
  v_admin uuid := (select id from auth.users limit 1);
begin
  -- Convênio nasce com a unidade que a sincronização leu do nome (nula quando não se sabe).
  perform public.aplicar_plano_de_cadastro('TESTE_U13', 'convenio', $j${"criar":[
    {"codigoOrigem":"1","nome":"Plano Teste","ativo":true,"unidade":"stella"},
    {"codigoOrigem":"2","nome":"Plano Teste - Unidade Sabin","ativo":true,"unidade":"sabin"},
    {"codigoOrigem":"3","nome":"Sabin Sinai Teste","ativo":true,"unidade":null}]}$j$);
  select convenio_id into v_stella from public.de_para where empresa = 'TESTE_U13' and codigo_origem = '1';
  select convenio_id into v_sabin from public.de_para where empresa = 'TESTE_U13' and codigo_origem = '2';
  select convenio_id, id into v_sinai, v_dp_sinai from public.de_para where empresa = 'TESTE_U13' and codigo_origem = '3';
  if (select unidade from public.convenios where id = v_sabin) is distinct from 'sabin' then falhas := falhas || ' CRIAR_SABIN'; end if;
  if (select unidade from public.convenios where id = v_sinai) is not null then falhas := falhas || ' CRIAR_SEM_UNIDADE'; end if;

  -- Renomear na origem não mexe na unidade (pode ter sido corrigida à mão).
  perform public.aplicar_plano_de_cadastro('TESTE_U13', 'convenio', '{"atualizar":[{"codigoOrigem":"2","nome":"Outro Nome"}]}');
  if (select unidade from public.convenios where id = v_sabin) is distinct from 'sabin' then falhas := falhas || ' RENOMEAR_MUDOU_UNIDADE'; end if;

  -- Pendência: uma por convênio sem unidade, sem duplicar.
  perform public.conferir_convenios_sem_unidade();
  perform public.conferir_convenios_sem_unidade();
  select count(*) into n from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U13' and estado = 'aberta';
  if n <> 1 then falhas := falhas || ' PENDENCIA_ESPERADO_1_VEIO_' || n; end if;

  -- Fecha só escolhendo a unidade, não à mão.
  begin
    perform public.resolver_pendencia(
      (select id from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U13' and estado = 'aberta'),
      v_admin, 'à mão');
    falhas := falhas || ' RESOLVEU_A_MAO';
  exception when others then
    if sqlerrm not like '%escolhendo a unidade%' then falhas := falhas || ' ERRO_INESPERADO_' || sqlerrm; end if;
  end;

  -- Receita: 3 procedimentos, um por convênio, no mês fictício.
  perform public.aplicar_mes_de_procedimentos('TESTE_U13', '1999-05', format($j${"gravar":[
    {"codigo_local":"1","conta":"A","linha":"1","data":"1999-05-05","valor_total":"100","convenio_id":%s},
    {"codigo_local":"1","conta":"B","linha":"1","data":"1999-05-06","valor_total":"20.5","convenio_id":%s},
    {"codigo_local":"1","conta":"C","linha":"1","data":"1999-05-07","valor_total":"3","convenio_id":%s}]}$j$,
    v_stella, v_sabin, v_sinai)::jsonb);

  if (select bruto::numeric from public.resumo_receita('1999-05', 'stella') where agrupamento = 'total') <> 100 then falhas := falhas || ' ABA_STELLA'; end if;
  if (select bruto::numeric from public.resumo_receita('1999-05', 'sabin') where agrupamento = 'total') <> 20.5 then falhas := falhas || ' ABA_SABIN'; end if;
  if (select bruto::numeric from public.resumo_receita('1999-05') where agrupamento = 'total') <> 123.5 then falhas := falhas || ' ABA_TODAS'; end if;
  if (select bruto::numeric from public.resumo_receita('1999-05') where agrupamento = 'unidade' and nome = 'Sem unidade') <> 3 then
    falhas := falhas || ' SEM_UNIDADE_EM_TODAS';
  end if;
  select count(*) into n from public.resumo_receita('1999-05', 'stella') where agrupamento = 'unidade';
  if n <> 1 then falhas := falhas || ' STELLA_SO_UMA_UNIDADE_' || n; end if;
  -- Issue 20: no gráfico do painel, Stella + Sabin + sem unidade (líquido) = Todas, e cada parte = a aba dela.
  if (select sum(liquido::numeric) from public.resumo_receita('1999-05') where agrupamento = 'unidade')
     <> (select liquido::numeric from public.resumo_receita('1999-05') where agrupamento = 'total') then
    falhas := falhas || ' UNIDADES_NAO_SOMAM_TODAS';
  end if;
  if (select liquido::numeric from public.resumo_receita('1999-05') where agrupamento = 'unidade' and nome = 'Albert Sabin')
     <> (select liquido::numeric from public.resumo_receita('1999-05', 'sabin') where agrupamento = 'total') then
    falhas := falhas || ' PARTE_SABIN_DIFERE_DA_ABA';
  end if;

  -- Editar a unidade audita, muda a aba dos procedimentos e fecha a pendência.
  perform public.definir_unidade_do_convenio(v_dp_sinai, 'sabin', v_admin);
  if (select bruto::numeric from public.resumo_receita('1999-05', 'sabin') where agrupamento = 'total') <> 23.5 then falhas := falhas || ' EDITAR_NAO_MUDOU_ABA'; end if;
  select count(*) into n from public.auditoria where acao = 'unidade_do_convenio_alterada' and detalhes ->> 'empresa' = 'TESTE_U13'
     and detalhes ->> 'antes' is null and detalhes ->> 'depois' = 'sabin';
  if n <> 1 then falhas := falhas || ' EDITAR_SEM_AUDITORIA'; end if;
  select count(*) into n from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U13' and estado = 'aberta';
  if n <> 0 then falhas := falhas || ' PENDENCIA_NAO_FECHOU'; end if;
  -- Mesma unidade de novo: não audita outra vez.
  perform public.definir_unidade_do_convenio(v_dp_sinai, 'sabin', v_admin);
  select count(*) into n from public.auditoria where acao = 'unidade_do_convenio_alterada' and detalhes ->> 'empresa' = 'TESTE_U13';
  if n <> 1 then falhas := falhas || ' EDITAR_IGUAL_AUDITOU'; end if;
  begin
    perform public.definir_unidade_do_convenio(v_dp_sinai, 'tni', v_admin);
    falhas := falhas || ' ACEITOU_UNIDADE_INVALIDA';
  exception when others then null;
  end;
  begin
    perform public.resumo_receita('1999-05', 'xyz');
    falhas := falhas || ' ACEITOU_ABA_INVALIDA';
  exception when others then null;
  end;

  -- Repasse: um lote com linhas das duas unidades aparece nas duas abas, cada uma com a sua parte arredondada.
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, data_repasse, linhas, total_exato, total_centavos)
  values ('TESTE_U13', '1999-06', '77', 'Dra. U13', '1999-06-10', 2, 10.01, 1001);
  insert into public.repasses (empresa, codigo_local, conta, linha, mes, numero_repasse, data_repasse, data, convenio_id,
                               nome_profissional_origem, valor_repassado_medico)
  values ('TESTE_U13', '1', 'A', '1', '1999-06', '77', '1999-06-10', '1999-05-05', v_stella, 'Dra. U13', 7.005),
         ('TESTE_U13', '1', 'B', '1', '1999-06', '77', '1999-06-10', '1999-05-06', v_sabin, 'Dra. U13', 3.005);
  select * into t from public.resumo_repasses('1999-06', 'stella') where agrupamento = 'total';
  if t.total_centavos <> '701' or t.linhas <> 1 then falhas := falhas || ' REPASSE_STELLA_' || t.total_centavos; end if;
  select * into t from public.resumo_repasses('1999-06', 'sabin') where agrupamento = 'titulo';
  if t.total_centavos <> '301' or t.numero_repasse <> '77' then falhas := falhas || ' REPASSE_SABIN_' || t.total_centavos; end if;
  select * into t from public.resumo_repasses('1999-06') where agrupamento = 'total';
  if t.total_centavos <> '1001' then falhas := falhas || ' REPASSE_TODAS_' || t.total_centavos; end if;
  -- Em Todas, uma linha por unidade com a parte de cada título; nas abas de unidade, não.
  if (select total_centavos from public.resumo_repasses('1999-06') where agrupamento = 'unidade' and nome = 'Stella Central') <> '701'
     or (select total_centavos from public.resumo_repasses('1999-06') where agrupamento = 'unidade' and nome = 'Albert Sabin') <> '301' then
    falhas := falhas || ' REPASSE_POR_UNIDADE';
  end if;
  if exists (select 1 from public.resumo_repasses('1999-06', 'sabin') where agrupamento = 'unidade') then
    falhas := falhas || ' REPASSE_UNIDADE_FORA_DE_TODAS';
  end if;

  -- A repassar: cada aba tem só os procedimentos dela; as duas juntas cabem em Todas (que ainda tem os sem unidade).
  if (select coalesce(sum(procedimentos), 0) from public.a_repassar('stella')) + (select coalesce(sum(procedimentos), 0) from public.a_repassar('sabin'))
     > (select coalesce(sum(procedimentos), 0) from public.a_repassar()) then
    falhas := falhas || ' A_REPASSAR_ABAS_PASSAM_DE_TODAS';
  end if;
  if not exists (select 1 from public.a_repassar('sabin') where bruto::numeric >= 23.5) then falhas := falhas || ' A_REPASSAR_SABIN'; end if;

  if falhas <> '' then raise exception 'TESTE_FALHOU:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
