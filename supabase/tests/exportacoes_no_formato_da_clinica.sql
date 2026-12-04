-- Teste da issue 42. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  t record;
  v_max integer;
  v_codigo text;
  m text;
  a text;
begin
  -- Nome comparável: sem acento, maiúscula nem espaço sobrando.
  if public.nome_comparavel('  Ótica  São   JOSÉ ') <> 'otica sao jose' then falhas := falhas || ' NOME_COMPARAVEL'; end if;

  -- Códigos: o novo nasce depois do maior; o mesmo nome escrito diferente recebe o mesmo código; chamar de novo não muda.
  select coalesce(max(numero), 0) into v_max from public.codigos_de_integracao where prefixo = 'F';
  select codigo into v_codigo from public.codigos_de_integracao('F', array['Fornecedor Teste U42']);
  if v_codigo <> 'F' || lpad((v_max + 1)::text, 3, '0') then falhas := falhas || ' CODIGO_NOVO_' || v_codigo; end if;
  if (select codigo from public.codigos_de_integracao('F', array['  FORNECEDOR teste u42 '])) <> v_codigo then
    falhas := falhas || ' CODIGO_MUDOU';
  end if;
  if (select count(*) from public.codigos_de_integracao('F', array['Fornecedor Teste U42', 'Outro Teste U42', ''])) <> 2 then
    falhas := falhas || ' CODIGO_VAZIO';
  end if;
  if (select codigo from public.codigos_de_integracao('M', array['Fornecedor Teste U42'])) like 'F%' then
    falhas := falhas || ' PREFIXO_MISTURADO';
  end if;
  begin
    perform public.codigos_de_integracao('E', array['x']);
    falhas := falhas || ' PREFIXO_INVALIDO_ACEITO';
  exception when raise_exception then null;
  end;

  -- Movimentos e categoria principal, com dados fictícios em 1999.
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_vencimento, data_efetivacao,
                                           situacao, debito_valor, debito_valor_efetivacao, credito_valor, credito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa, tipo_cliente_fornecedor,
                                           cliente_fornecedor, conta, forma_efetivacao)
  values
    ('TESTE_U42', '1', 'A', '1999-07', '1999-07-01', '1999-07-20', '1999-07-10', 'PAGA', 100, 100, null, null, '1.02.01.001', 'Aluguel (STELLA)', 'Fornecedor', 'Imobiliária U42', 'Banco U42', 'PIX'),
    ('TESTE_U42', '1', 'B', '1999-07', '1999-07-01', '1999-07-21', '1999-07-11', 'PAGA', 5, 5, null, null, '1.02.01.001', 'Software (STELLA)', 'Fornecedor', 'imobiliária u42', 'Banco U42', 'PIX'),
    ('TESTE_U42', '1', 'C', '1999-07', '1999-07-01', '1999-07-22', '1999-07-12', 'PAGA', 7, 7, null, null, '1.02.01.001', 'Aluguel (STELLA)', 'Fornecedor', 'Imobiliária U42', 'Banco U42', 'PIX'),
    ('TESTE_U42', '1', 'D', '1999-07', '1999-07-01', '1999-07-12', '1999-07-12', 'RECEBIDA', null, null, 250, 250, '1.01.01.001', 'Receitas Consultas (STELLA)', 'Paciente', null, 'Banco U42', 'Cartão de Crédito'),
    ('TESTE_U42', '1', 'E', '1999-07', '1999-07-01', '1999-07-13', '1999-07-13', 'PAGA', 999, 999, null, null, '0.02.01.001', 'Fechamento U42', 'Fornecedor', 'Banco U42', 'Caixa U42', 'Dinheiro');

  select * into t from public.categoria_principal_dos_fornecedores('1999-07-01', '1999-07-31')
   where public.nome_comparavel(nome) = 'imobiliaria u42';
  if t.categoria is distinct from (select coalesce(cat.nome, 'Sem categoria') from public.categoria_do_item ci
                                     join public.categorias cat on cat.id = ci.categoria_id
                                    where ci.natureza = 'pagar' and ci.item = 'Aluguel') then
    falhas := falhas || ' CATEGORIA_PRINCIPAL_' || coalesce(t.categoria, 'nula');
  end if;

  if (select count(*) from public.movimentos_do_periodo('todas', '1999-07-01', '1999-07-31', 'Banco U42')) <> 4 then
    falhas := falhas || ' MOVIMENTOS_CONTA';
  end if;
  select * into t from public.movimentos_do_periodo('todas', '1999-07-01', '1999-07-31') x where x.conta = 'Caixa U42';
  if not t.fora or t.grupo <> 'Abertura e fechamento de caixa' then falhas := falhas || ' MOVIMENTO_FORA_' || coalesce(t.grupo, 'nulo'); end if;
  select * into t from public.movimentos_do_periodo('todas', '1999-07-01', '1999-07-31') x where x.natureza = 'receber';
  if t.grupo <> 'Receita operacional' or t.item <> 'Receitas Consultas' or t.unidade <> 'stella' then falhas := falhas || ' MOVIMENTO_RECEITA'; end if;

  -- Dados reais: os movimentos somam o mesmo que o movimento por conta corrente (incluindo transferência).
  for m in select distinct to_char(k.data_efetivacao, 'YYYY-MM') from public.contas_pagar_receber k
            where k.visto_na_ultima_sync and k.data_efetivacao >= '2026-10-01' loop
    foreach a in array array['stella', 'todas'] loop
      if (select coalesce(sum(case x.natureza when 'receber' then 1 else -1 end * x.valor::numeric), 0)
            from public.movimentos_do_periodo(a, to_date(m || '-01', 'YYYY-MM-DD'), (to_date(m || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date) x)
         <> (select coalesce(sum(case x.natureza when 'receber' then 1 else -1 end * x.total::numeric), 0)
               from public.movimento_por_conta_corrente(a, to_date(m || '-01', 'YYYY-MM-DD'), (to_date(m || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date) x) then
        falhas := falhas || ' REAL_' || m || '_' || a;
      end if;
    end loop;
  end loop;

  if falhas <> '' then raise exception 'FALHAS:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
