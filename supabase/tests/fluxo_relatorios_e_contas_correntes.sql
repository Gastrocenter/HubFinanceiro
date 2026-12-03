-- Teste das issues 32, 34 e 40. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
-- Parte 1, dados fictícios em 1999 (hoje = 15/07/1999): conta paga antes do vencimento, vencida, projetada, fora do
-- resultado (raiz 0) e de paciente. Parte 2, dados reais: o fluxo e as contas correntes somam o realizado do painel.
do $$
declare
  falhas text := '';
  t record;
  n numeric;
  m text;
  a text;
begin
  insert into public.contas_pagar_receber (empresa, codigo_local, numero, mes, data_inclusao, data_vencimento, data_efetivacao,
                                           situacao, debito_valor, debito_valor_efetivacao, credito_valor, credito_valor_efetivacao,
                                           grupo_receita_despesa, nome_grupo_receita_despesa, tipo_cliente_fornecedor,
                                           cliente_fornecedor, conta, forma_efetivacao)
  values
    ('TESTE_U32', '1', 'A', '1999-07', '1999-07-01', '1999-07-20', '1999-07-10', 'PAGA', 100, 100, null, null, '1.02.01.001', 'Aluguel U32 (STELLA)', 'Fornecedor', 'Fornecedor U32', 'Banco U32', 'PIX'),
    ('TESTE_U32', '1', 'B', '1999-07', '1999-07-01', '1999-07-05', null, 'PAGAR', 40, null, null, null, '1.02.01.001', 'Aluguel U32 (STELLA)', 'Fornecedor', 'Fornecedor U32', '', ''),
    ('TESTE_U32', '1', 'C', '1999-07', '1999-07-01', '1999-07-25', null, 'PAGAR', 30, null, null, null, '1.02.01.001', 'Aluguel U32 (STELLA)', 'Fornecedor', 'Fornecedor U32', '', ''),
    ('TESTE_U32', '1', 'D', '1999-07', '1999-07-01', '1999-07-11', '1999-07-11', 'PAGA', 999, 999, null, null, '0.02.01.001', 'Fechamento U32', 'Fornecedor', 'Banco U32', 'Banco U32', 'DOC/TED'),
    ('TESTE_U32', '1', 'E', '1999-07', '1999-07-01', '1999-07-12', '1999-07-12', 'RECEBIDA', null, null, 250, 250, '1.01.01.001', 'Consulta U32 (STELLA)', 'Paciente', null, 'Banco U32', 'Cartão de Crédito'),
    ('TESTE_U32', '1', 'F', '1999-07', '1999-07-01', '1999-07-12', '1999-07-12', 'RECEBIDA', null, null, 70, 70, '1.01.01.001', 'Consulta U32 (STELLA)', 'Convênio', 'Convênio U34', 'Caixa U32', 'Dinheiro');

  -- Fluxo: a paga entra no dia da efetivação (10), não no vencimento (20); a fora do resultado não entra; a vencida vai
  -- para "vencido" (sem dia), a de 25/07 é projetada.
  select coalesce(sum(x.total::numeric), 0) into n from public.fluxo_de_caixa('todas', '1999-07-01', '1999-07-31', '1999-07-15') x
   where x.classe = 'realizado' and x.natureza = 'pagar';
  if n <> 100 then falhas := falhas || ' FLUXO_PAGO_' || n; end if;
  if not exists (select 1 from public.fluxo_de_caixa('todas', '1999-07-01', '1999-07-31', '1999-07-15') x
                  where x.classe = 'realizado' and x.dia = '1999-07-10' and x.total::numeric = 100) then
    falhas := falhas || ' FLUXO_DIA_DA_EFETIVACAO';
  end if;
  select * into t from public.fluxo_de_caixa('todas', '1999-07-01', '1999-07-31', '1999-07-15') x
   where x.classe = 'vencido' and x.natureza = 'pagar';
  if t.dia is not null or t.total::numeric <> 40 or t.contas <> 1 then falhas := falhas || ' FLUXO_VENCIDO'; end if;
  select * into t from public.fluxo_de_caixa('todas', '1999-07-01', '1999-07-31', '1999-07-15') x where x.classe = 'projetado';
  if t.dia <> '1999-07-25' or t.total::numeric <> 30 then falhas := falhas || ' FLUXO_PROJETADO'; end if;
  select coalesce(sum(x.total::numeric), 0) into n from public.fluxo_de_caixa('todas', '1999-07-01', '1999-07-31', '1999-07-15') x
   where x.classe = 'realizado' and x.natureza = 'receber';
  if n <> 320 then falhas := falhas || ' FLUXO_RECEBIDO_' || n; end if;

  -- Maiores: sem paciente; o total geral inclui tudo o que foi recebido.
  if exists (select 1 from public.maiores_por_valor('receber', 'todas', '1999-07-01', '1999-07-31') x where x.nome = 'Paciente') then
    falhas := falhas || ' MAIORES_COM_PACIENTE';
  end if;
  select * into t from public.maiores_por_valor('receber', 'todas', '1999-07-01', '1999-07-31');
  if t.nome <> 'Convênio U34' or t.total::numeric <> 70 or t.total_geral::numeric <> 320 then falhas := falhas || ' MAIORES'; end if;

  -- Contas correntes: a transferência/fechamento aparece marcada como fora.
  select * into t from public.movimento_por_conta_corrente('todas', '1999-07-01', '1999-07-31') x
   where x.conta = 'Banco U32' and x.natureza = 'pagar' and not x.fora;
  if t.total::numeric <> 100 then falhas := falhas || ' CORRENTE_PAGO'; end if;
  select * into t from public.movimento_por_conta_corrente('todas', '1999-07-01', '1999-07-31') x
   where x.conta = 'Banco U32' and x.fora;
  if t.total::numeric <> 999 then falhas := falhas || ' CORRENTE_FORA'; end if;
  if (select count(*) from public.movimentos_da_conta_corrente('todas', '1999-07-01', '1999-07-31', 'Banco U32')) <> 3 then
    falhas := falhas || ' MOVIMENTOS';
  end if;
  if exists (select 1 from public.movimentos_da_conta_corrente('todas', '1999-07-01', '1999-07-31', 'Banco U32') x
              where x.natureza = 'receber' and x.fornecedor is distinct from 'Paciente') then
    falhas := falhas || ' MOVIMENTO_PACIENTE';
  end if;

  -- Parte 2: nos meses reais com contas efetivadas, o realizado do fluxo e das contas correntes é o do painel.
  for m in select distinct to_char(k.data_efetivacao, 'YYYY-MM') from public.contas_pagar_receber k
            where k.visto_na_ultima_sync and k.data_efetivacao >= '2025-01-01' loop
    foreach a in array array['stella', 'sabin', 'todas'] loop
      select coalesce(sum(x.total::numeric), 0) into n from public.realizado_por_mes(a, m, m) x;
      if (select coalesce(sum(x.total::numeric), 0) from public.fluxo_de_caixa(a, to_date(m || '-01', 'YYYY-MM-DD'),
                 (to_date(m || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date) x
           where x.classe = 'realizado' and not x.abaixo_da_linha) <> n then
        falhas := falhas || ' FLUXO_REAL_' || m || '_' || a;
      end if;
      if (select coalesce(sum(x.total::numeric), 0) from public.movimento_por_conta_corrente(a, to_date(m || '-01', 'YYYY-MM-DD'),
                 (to_date(m || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date) x
           where not x.fora and not x.abaixo_da_linha) <> n then
        falhas := falhas || ' CORRENTES_REAL_' || m || '_' || a;
      end if;
    end loop;
  end loop;

  if falhas <> '' then raise exception 'FALHAS:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
