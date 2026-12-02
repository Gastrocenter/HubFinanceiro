-- Teste da issue 23: as planilhas do Omie leem as exclusões de contas_do_resultado, não trazem paciente e somam o
-- realizado. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  v numeric;
  t record;
  v_categoria bigint;
begin
  insert into public.categorias (natureza, nome) values ('pagar', 'Teste Omie U23') returning id into v_categoria;
  insert into public.categoria_do_item (natureza, item, categoria_id) values ('pagar', 'Item Omie U23', v_categoria);

  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_efetivacao, data_vencimento,
                                           situacao, credito_valor, credito_valor_efetivacao, debito_valor, debito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa, tipo_cliente_fornecedor, cliente_fornecedor)
  values
    ('TESTE_U23', '1', 'A', '1999-07', '1999-07-01', '1999-07-03', '1999-07-03', 'PAGA', null, null, 100, 100.10, '1.02.01.001', 'Item Omie U23 (STELLA)', 'Fornecedor', 'Fornecedor U23'),
    ('TESTE_U23', '1', 'B', '1999-07', '1999-07-01', '1999-07-04', '1999-07-04', 'PAGA', null, null, 50, 50, '2.02.01.001', 'Item Omie U23 (SABIN)', 'Fornecedor', ' Fornecedor U23 '),
    ('TESTE_U23', '1', 'C', '1999-07', '1999-07-01', '1999-07-05', '1999-07-05', 'PAGA', null, null, 9, 9, '1.02.01.001', 'Taxa U23 (STELLA)', 'Paciente', null),
    ('TESTE_U23', '1', 'D', '1999-07', '1999-07-01', null, '2099-01-10', 'RECEBER', 30, null, null, null, '1.01.01.001', 'Receita U23 (STELLA)', 'Convênio', 'Convênio U23'),
    ('TESTE_U23', '1', 'E', '1999-07', '1999-07-01', '1999-07-06', '1999-07-06', 'PAGA', null, null, 1000, 1000, '0.02.01.001', 'Fechamento U23', 'Fornecedor', 'Banco U23'),
    ('TESTE_U23', '1', 'F', '1999-05', '1999-05-01', '1999-05-06', '1999-05-06', 'PAGA', null, null, 70, 70, '1.02.01.001', 'Item Omie U23 (STELLA)', 'Fornecedor', 'Antigo U23'),
    ('TESTE_U23', '1', 'G', '1999-07', '1999-07-01', '1999-07-07', '1999-07-07', 'RECEBIDA', 5, 5, null, null, '1.01.01.001', 'Receita U23 (STELLA)', 'Paciente', null);

  -- Categorias: a nova soma as duas unidades; "Sem categoria" por natureza; a raiz 0 fica fora; nada de Transferência.
  select * into t from public.planilha_omie_categorias('1999-07-01', '1999-07-31') where categoria = 'Teste Omie U23';
  if t.pago::numeric is distinct from 150.10 or t.contas <> 2 or t.itens <> 'Item Omie U23' then
    falhas := falhas || ' CATEGORIA_' || coalesce(t.pago, 'nulo') || '_' || coalesce(t.contas::text, 'nulo');
  end if;
  select pago::numeric into v from public.planilha_omie_categorias('1999-07-01', '1999-07-31') where categoria = 'Sem categoria' and natureza = 'pagar';
  if v is distinct from 9 then falhas := falhas || ' SEM_CATEGORIA_PAGAR_' || coalesce(v::text, 'nulo'); end if;
  select recebido::numeric into v from public.planilha_omie_categorias('1999-07-01', '1999-07-31') where categoria = 'Sem categoria' and natureza = 'receber';
  if v is distinct from 5 then falhas := falhas || ' SEM_CATEGORIA_RECEBER_' || coalesce(v::text, 'nulo'); end if;
  select sum(pago::numeric) into v from public.planilha_omie_categorias('1999-07-01', '1999-07-31');
  if v is distinct from 159.10 then falhas := falhas || ' PAGO_TOTAL_' || coalesce(v::text, 'nulo'); end if;
  if exists (select 1 from public.planilha_omie_categorias('1999-07-01', '1999-07-31')
              where public.slug_da_categoria(categoria) in ('transferencia', 'transicao-de-sistema')) then
    falhas := falhas || ' CATEGORIA_FORA_DO_OMIE';
  end if;

  -- Cadastros: nome sem espaços nas pontas, as duas unidades, conta em aberto fora do período; sem paciente nem raiz 0.
  -- (O banco já recusa nome de paciente na conta: restrição contas_sem_dado_de_paciente, ADR-0005.)
  select * into t from public.planilha_omie_cadastros('1999-07-01', '1999-07-31') where nome = 'Fornecedor U23';
  if t.unidades is distinct from array['sabin', 'stella'] or t.pago_no_periodo::numeric <> 150.10 or t.contas_no_periodo <> 2
     or t.contas_em_aberto <> 0 then
    falhas := falhas || ' FORNECEDOR_' || coalesce(t.unidades::text, 'nulo') || '_' || coalesce(t.pago_no_periodo, 'nulo');
  end if;
  -- Em aberto (de qualquer data) fica à parte do realizado no período.
  select * into t from public.planilha_omie_cadastros('1999-07-01', '1999-07-31') where nome = 'Convênio U23';
  if t.tipo is distinct from 'Convênio' or t.contas_em_aberto <> 1 or t.valor_em_aberto::numeric <> 30
     or t.contas_no_periodo <> 0 or t.recebido_no_periodo::numeric <> 0 then
    falhas := falhas || ' CONVENIO';
  end if;
  if exists (select 1 from public.planilha_omie_cadastros('1999-07-01', '1999-07-31') where tipo = 'Paciente' or nome in ('Banco U23', 'Antigo U23')) then
    falhas := falhas || ' CADASTRO_INDEVIDO';
  end if;

  -- Médicos: títulos ativos a partir do mês, por profissional (aqui sem de-para, pelo nome de origem).
  insert into public.titulos_repasse (empresa, mes, numero_repasse, nome_profissional_origem, data_repasse, linhas, total_exato, total_centavos)
  values ('TESTE_U23', '2099-01', '1', 'Dra. U23', '2099-01-10', 1, 10.01, 1001),
         ('TESTE_U23', '2099-02', '2', 'Dra. U23', '2099-02-10', 1, 5, 500),
         ('TESTE_U23', '2098-12', '3', 'Dra. U23', '2098-12-10', 1, 1, 100);
  select * into t from public.planilha_omie_medicos('2099-01') where nome = 'Dra. U23';
  if t.titulos is distinct from 2 or t.total_centavos <> '1501' or t.ultimo_mes <> '2099-02' then
    falhas := falhas || ' MEDICO_' || coalesce(t.total_centavos, 'nulo');
  end if;

  begin
    perform public.planilha_omie_categorias('1999-07-31', '1999-07-01');
    falhas := falhas || ' ACEITOU_PERIODO_INVERTIDO';
  exception when others then null;
  end;
  begin
    perform public.planilha_omie_medicos('2099-13');
    falhas := falhas || ' ACEITOU_MES_INVALIDO';
  exception when others then null;
  end;

  -- O resultado continua igual depois de recriar contas_do_resultado.
  if (select sum(total::numeric) from public.resultado_do_mes('1999-07', 'todas') where classe = 'realizado' and natureza = 'pagar' and motivo is null)
     is distinct from 159.10 then
    falhas := falhas || ' RESULTADO_MUDOU';
  end if;

  if falhas <> '' then raise exception 'TESTE_FALHOU:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
