-- Teste da issue 33 (DRE gerencial). Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  t record;
  n numeric;
  m text;
  a text;
  v_usuario uuid := (select id from auth.users limit 1);
  v_pendencia bigint;
begin
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_vencimento, data_efetivacao,
                                           situacao, debito_valor, debito_valor_efetivacao, credito_valor, credito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa, tipo_cliente_fornecedor, cliente_fornecedor)
  values
    ('TESTE_T33', '1', 'A', '1999-07', '1999-07-01', '1999-07-05', '1999-07-05', 'PAGA', 100, 100.10, null, null, '1.02.01.001', 'Aluguel (STELLA)', 'Fornecedor', 'Imobiliária T33'),
    ('TESTE_T33', '1', 'B', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'RECEBIDA', null, null, 500, 500, '1.01.01.001', 'Receitas Consultas (STELLA)', 'Paciente', null),
    ('TESTE_T33', '1', 'C', '1999-07', '1999-07-01', '1999-07-07', '1999-07-07', 'PAGA', 30, 30, null, null, '1.02.01.001', 'Item Novo T33 (STELLA)', 'Fornecedor', 'Fornecedor T33'),
    ('TESTE_T33', '1', 'D', '1999-07', '1999-07-01', '1999-07-08', '1999-07-08', 'PAGA', 70, 70, null, null, '1.02.01.001', 'Investimentos Eletrônicos (STELLA)', 'Fornecedor', 'Loja T33'),
    ('TESTE_T33', '1', 'E', '1999-07', '1999-07-01', '1999-07-09', '1999-07-09', 'PAGA', 999, 999, null, null, '0.02.01.001', 'Fechamento T33', 'Fornecedor', 'Banco T33'),
    ('TESTE_T33', '1', 'F', '1999-07', '1999-07-01', '1999-07-10', null, 'PAGAR', 5, null, null, null, '1.02.01.001', 'Aluguel (STELLA)', 'Fornecedor', 'Imobiliária T33');

  -- Soma por grupo: o pago pelo valor efetivado, a raiz 0 fora, a conta em aberto fora, o item novo sem grupo.
  select * into t from public.dre_do_periodo('todas', '1999-07', '1999-07') where grupo = 'despesas_administrativas' and item = 'Aluguel';
  if t.total::numeric <> 100.10 or t.contas <> 1 or t.natureza <> 'pagar' then falhas := falhas || ' ALUGUEL'; end if;
  select * into t from public.dre_do_periodo('todas', '1999-07', '1999-07') where grupo = 'receita_operacional';
  if t.total::numeric <> 500 or t.natureza <> 'receber' then falhas := falhas || ' RECEITA'; end if;
  select * into t from public.dre_do_periodo('todas', '1999-07', '1999-07') where grupo is null;
  if t.item <> 'Item Novo T33' or t.total::numeric <> 30 then falhas := falhas || ' SEM_GRUPO'; end if;
  select * into t from public.dre_do_periodo('todas', '1999-07', '1999-07') where grupo = 'investimento';
  if t.total::numeric <> 70 then falhas := falhas || ' INVESTIMENTO'; end if;
  select coalesce(sum(x.total::numeric), 0) into n from public.dre_do_periodo('todas', '1999-07', '1999-07') x;
  if n <> 700.10 then falhas := falhas || ' TOTAL_' || n; end if;
  if exists (select 1 from public.dre_do_periodo('sabin', '1999-07', '1999-07')) then falhas := falhas || ' ABA'; end if;

  -- Cada valor abre as contas que o somam, sem paciente.
  select coalesce(sum(x.valor::numeric), 0) into n from public.contas_do_dre('todas', '1999-07', 'despesas_administrativas', 'Aluguel') x;
  if n <> 100.10 then falhas := falhas || ' DETALHE'; end if;
  if (select fornecedor from public.contas_do_dre('todas', '1999-07', 'receita_operacional')) is distinct from 'Paciente' then
    falhas := falhas || ' DETALHE_PACIENTE';
  end if;
  if (select count(*) from public.contas_do_dre('todas', '1999-07', 'sem-grupo')) <> 1 then falhas := falhas || ' DETALHE_SEM_GRUPO'; end if;

  -- Pendência do item sem grupo: abre, não fecha à mão, fecha sozinha quando o item ganha grupo.
  perform public.conferir_itens_sem_grupo_do_dre();
  select id into v_pendencia from public.pendencias
   where tipo = 'item_sem_grupo_do_dre' and empresa = 'TESTE_T33' and referencia = 'pagar:Item Novo T33' and estado = 'aberta';
  if v_pendencia is null then falhas := falhas || ' PENDENCIA_NAO_ABRIU'; end if;
  if exists (select 1 from public.pendencias where tipo = 'item_sem_grupo_do_dre' and empresa = 'TESTE_T33' and referencia like '%Aluguel%') then
    falhas := falhas || ' PENDENCIA_DE_ITEM_LIGADO';
  end if;
  begin
    perform public.resolver_pendencia(v_pendencia, v_usuario, 'teste');
    falhas := falhas || ' RESOLVEU_A_MAO';
  exception when raise_exception then null;
  end;

  if not public.definir_grupo_do_item('pagar', 'Item Novo T33', 'despesas_administrativas', v_usuario) then
    falhas := falhas || ' DEFINIR_NAO_MUDOU';
  end if;
  if public.definir_grupo_do_item('pagar', 'Item Novo T33', 'despesas_administrativas', v_usuario) then
    falhas := falhas || ' DEFINIR_REPETIDO_MUDOU';
  end if;
  if not exists (select 1 from public.auditoria where acao = 'grupo_do_dre_alterado' and entidade_id = 'pagar:Item Novo T33') then
    falhas := falhas || ' AUDITORIA';
  end if;
  begin
    perform public.definir_grupo_do_item('pagar', 'Item Novo T33', 'nao_existe', v_usuario);
    falhas := falhas || ' GRUPO_INVALIDO_ACEITO';
  exception when raise_exception then null;
  end;
  perform public.conferir_itens_sem_grupo_do_dre();
  if exists (select 1 from public.pendencias where id = v_pendencia and estado = 'aberta') then
    falhas := falhas || ' PENDENCIA_NAO_FECHOU';
  end if;

  -- Dados reais, desde out/2026: o DRE (tudo o que não fica fora) = realizado do painel + o que o painel põe abaixo da
  -- linha (investimento e retirada pelas categorias do Hub).
  for m in select distinct to_char(k.data_efetivacao, 'YYYY-MM') from public.contas_pagar_receber k
            where k.visto_na_ultima_sync and k.data_efetivacao >= '2026-10-01' loop
    foreach a in array array['stella', 'sabin', 'todas'] loop
      select coalesce(sum(case x.natureza when 'receber' then 1 else -1 end * x.total::numeric), 0) into n
        from public.realizado_por_mes(a, m, m) x;
      n := n + coalesce((select sum(case c.natureza when 'receber' then 1 else -1 end * c.valor)
                           from public.contas_do_resultado(a) c
                          where c.efetivada and not c.fora and c.abaixo_da_linha
                            and to_char(c.data_efetivacao, 'YYYY-MM') = m), 0);
      if (select coalesce(sum(case x.natureza when 'receber' then 1 else -1 end * x.total::numeric), 0)
            from public.dre_do_periodo(a, m, m) x) <> n then
        falhas := falhas || ' REAL_' || m || '_' || a;
      end if;
    end loop;
  end loop;

  if falhas <> '' then raise exception 'FALHAS:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
