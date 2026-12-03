-- Teste das issues 35, 36 e 37. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
-- Parte 1, com dados fictícios em 1999: um médico, um profissional marcado como não médico e um sem de-para.
-- Parte 2, sobre os dados reais: as funções novas somam o mesmo que resumo_receita e resumo_repasses.
do $$
declare
  falhas text := '';
  v_medico bigint;
  v_outro bigint;
  v_conv bigint;
  t record;
  m text;
  a text;
  r record;
  n numeric;
begin
  -- Parte 1
  insert into public.profissionais (nome, eh_medico) values ('Médico T35', true) returning id into v_medico;
  insert into public.profissionais (nome, eh_medico) values ('Técnica T35', false) returning id into v_outro;
  insert into public.convenios (nome, unidade) values ('Convênio T36', 'stella') returning id into v_conv;
  insert into public.recebiveis (empresa, codigo_local, conta, linha, mes, data, profissional_id, convenio_id,
                                 nome_profissional_origem, descricao_procedimento, especialidade_profissional,
                                 valor_total, valor_glosa, valor_recuperado)
  values
    ('TESTE_T35', '1', 'A', '1', '1999-07', '1999-07-05', v_medico, v_conv, 'Médico T35', 'Consulta', 'Gastro', 100.10, 10, 1),
    ('TESTE_T35', '1', 'A', '2', '1999-07', '1999-07-05', v_medico, v_conv, 'Médico T35', 'Consulta', 'Gastro', 0.20, 0, 0),
    ('TESTE_T35', '1', 'A', '3', '1999-07', '1999-07-12', v_medico, v_conv, 'Médico T35', 'Endoscopia', 'Gastro', 300, 0, 0),
    ('TESTE_T35', '1', 'B', '1', '1999-07', '1999-07-06', v_outro, v_conv, 'Técnica T35', 'Curativo', '', 50, 0, 0),
    ('TESTE_T35', '1', 'C', '1', '1999-07', '1999-07-07', null, v_conv, 'Sem de-para T35', 'Consulta', '', 25, 5, 0);

  select * into t from public.producao_por_profissional('1999-07', '1999-07', 'todas') where agrupamento = 'total';
  if t.procedimentos <> 5 or t.dias <> 4 or t.bruto::numeric <> 475.30 or t.glosa::numeric <> 15 then
    falhas := falhas || ' T35_TOTAL_' || coalesce(t.procedimentos::text, 'nulo') || '_' || coalesce(t.dias::text, 'nulo');
  end if;
  select * into t from public.producao_por_profissional('1999-07', '1999-07', 'todas') where profissional_id = v_medico;
  if t.procedimentos <> 3 or t.dias <> 2 or t.bruto::numeric <> 400.30 or t.especialidade <> 'Gastro' or not t.eh_medico then
    falhas := falhas || ' T35_MEDICO';
  end if;
  select * into t from public.producao_por_profissional('1999-07', '1999-07', 'todas') where profissional_id = v_outro;
  if t.eh_medico is distinct from false then falhas := falhas || ' T35_NAO_MEDICO'; end if;
  select * into t from public.producao_por_profissional('1999-07', '1999-07', 'todas')
   where agrupamento = 'profissional' and profissional_id is null;
  if t.nome is distinct from 'Sem de-para T35' or t.eh_medico is not null or t.bruto::numeric <> 25 then
    falhas := falhas || ' T35_SEM_DE_PARA';
  end if;
  -- Aba: o convênio é da Stella; na Sabin não aparece nada.
  if exists (select 1 from public.producao_por_profissional('1999-07', '1999-07', 'sabin')) then
    falhas := falhas || ' T35_ABA';
  end if;
  -- Página do médico: dia da semana conta só os dias atendidos (05/07/1999 e 12/07/1999 são segundas).
  select * into t from public.producao_do_profissional(v_medico, '1999-07', '1999-07', 'todas') where agrupamento = 'dia_semana';
  if t.chave <> '1' or t.procedimentos <> 3 or t.dias <> 2 then falhas := falhas || ' T35_DIA_SEMANA'; end if;
  select * into t from public.producao_do_profissional(v_medico, '1999-07', '1999-07', 'todas')
   where agrupamento = 'procedimento' order by procedimentos desc limit 1;
  if t.chave <> 'Consulta' or t.procedimentos <> 2 then falhas := falhas || ' T35_MAIS_FEITO'; end if;

  -- Convênio: produção e a receber pelo nome, de qualquer vencimento.
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_vencimento, situacao, credito_valor,
                                           tipo_cliente_fornecedor, cliente_fornecedor, grupo_receita_despesa,
                                           nome_grupo_receita_despesa)
  values ('TESTE_T36', '1', 'X', '1999-07', '1990-01-01', '1990-01-10', 'RECEBER', 70.05, 'Convênio', ' convênio t36 ', '1.01.01.001', 'Receita'),
         ('TESTE_T36', '1', 'Y', '1999-07', '1999-07-01', '1999-08-10', 'RECEBIDA', 999, 'Convênio', 'Convênio T36', '1.01.01.001', 'Receita');
  select * into t from public.producao_por_convenio('1999-07', 'todas') where convenio_id = v_conv;
  if t.procedimentos <> 5 or t.bruto::numeric <> 475.30 or t.a_receber::numeric <> 70.05 or t.contas_a_receber <> 1 then
    falhas := falhas || ' T36_CONVENIO_' || coalesce(t.a_receber, 'nulo');
  end if;
  if (select count(*) from public.contas_do_convenio(v_conv, '1999-07-31') where vencida) <> 1 then
    falhas := falhas || ' T36_CONTAS';
  end if;
  select * into t from public.resumo_do_convenio(v_conv, '1999-06', '1999-07') where mes = '1999-07';
  if t.bruto::numeric <> 475.30 or t.glosa::numeric <> 15 then falhas := falhas || ' T36_RESUMO'; end if;
  if (select count(*) from public.resumo_do_convenio(v_conv, '1999-02', '1999-07')) <> 6 then falhas := falhas || ' T36_SEIS_MESES'; end if;
  select * into t from public.listar_procedimentos('1999-07', 'todas', 'glosa', v_conv) limit 1;
  if t.total_linhas <> 2 or t.total_glosa::numeric <> 15 then falhas := falhas || ' T36_GLOSAS'; end if;

  -- Parte 2, dados reais.
  for m in select distinct r2.mes from public.recebiveis r2 where r2.visto_na_ultima_sync and r2.mes > '2000' loop
    foreach a in array array['stella', 'sabin', 'todas'] loop
      select * into r from public.resumo_receita(m, a) where agrupamento = 'total';
      select * into t from public.producao_por_profissional(m, m, a) where agrupamento = 'total';
      if coalesce(t.procedimentos, 0) <> coalesce(r.linhas, 0) or coalesce(t.bruto, '0')::numeric <> coalesce(r.bruto, '0')::numeric
         or coalesce(t.glosa, '0')::numeric <> coalesce(r.glosa, '0')::numeric then
        falhas := falhas || ' MEDICOS_' || m || '_' || a;
      end if;
      select coalesce(sum(x.bruto::numeric), 0) into n from public.producao_por_profissional(m, m, a) x where x.agrupamento = 'profissional';
      if n <> coalesce(r.bruto, '0')::numeric then falhas := falhas || ' RANKING_' || m || '_' || a; end if;
      select coalesce(sum(x.bruto::numeric), 0) into n from public.producao_por_convenio(m, a) x;
      if n <> coalesce(r.bruto, '0')::numeric then falhas := falhas || ' CONVENIOS_BRUTO_' || m || '_' || a; end if;
      select coalesce(sum(x.glosa::numeric), 0) into n from public.producao_por_convenio(m, a) x;
      if n <> coalesce(r.glosa, '0')::numeric then falhas := falhas || ' CONVENIOS_GLOSA_' || m || '_' || a; end if;
    end loop;
  end loop;

  -- Demonstrativo: cada título arredondado uma vez soma a linha do profissional no resumo_repasses (dois meses recentes).
  for m in select distinct t2.mes from public.titulos_repasse t2 where t2.ativo order by 1 desc limit 2 loop
    foreach a in array array['stella', 'todas'] loop
      for r in select * from public.resumo_repasses(m, a) x where x.agrupamento = 'profissional' loop
        select coalesce(sum(c), 0) into n from (
          select (round(sum(d.valor_repassado::numeric), 2) * 100)::bigint as c
            from public.demonstrativo_de_repasse(m, a, r.profissional_id, case when r.profissional_id is null then r.nome end) d
           group by d.numero_repasse) s;
        if n <> r.total_centavos::numeric then
          falhas := falhas || ' DEMONSTRATIVO_' || m || '_' || a || '_' || coalesce(r.profissional_id::text, r.nome);
        end if;
      end loop;
    end loop;
  end loop;

  if falhas <> '' then raise exception 'FALHAS:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
