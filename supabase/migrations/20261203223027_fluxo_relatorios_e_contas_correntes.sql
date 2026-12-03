-- Issues 32, 34 e 40: fluxo de caixa, maiores clientes e fornecedores e contas correntes.

-- 1. contas_do_resultado continua o ÚNICO lugar das exclusões. Ela passa a devolver também o id, o número, a conta
--    corrente e a forma de pagamento da conta (issue 40), no fim. Muda o tipo de retorno, então é recriada: mesmo corpo
--    de 20261201203332_preparar_omie.sql, mais as quatro colunas. Quem a chama lê as colunas pelo nome e não muda.
drop function public.contas_do_resultado(text);
create function public.contas_do_resultado(p_aba text)
returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date,
               unidade text, categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean,
               abaixo_da_linha boolean, valor numeric, cliente_fornecedor text, tipo_cliente_fornecedor text,
               id bigint, numero text, conta text, forma_efetivacao text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with contas as materialized (
    select c.id, c.numero, c.conta, c.forma_efetivacao, c.situacao, c.data_vencimento, c.data_efetivacao,
           c.grupo_receita_despesa as v_codigo, c.nome_grupo_receita_despesa as v_nome,
           case when c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor,
           c.cliente_fornecedor as v_cliente, c.tipo_cliente_fornecedor as v_tipo
      from public.contas_pagar_receber c
     where c.visto_na_ultima_sync
       and c.situacao in ('PAGAR', 'PAGA', 'RECEBER', 'RECEBIDA')
  ),
  base as materialized (
    select public.natureza_da_conta(c.situacao) as v_natureza, c.situacao, c.data_vencimento, c.data_efetivacao,
           public.unidade_do_plano(c.v_codigo) as v_unidade,
           split_part(btrim(c.v_codigo), '.', 1) as v_raiz,
           public.natureza_do_plano(c.v_codigo) as v_natureza_do_plano,
           public.item_sem_unidade(c.v_nome) as v_item,
           c.v_valor, c.v_cliente, c.v_tipo, c.id, c.numero, c.conta, c.forma_efetivacao
      from contas c
     where p_aba = 'todas' or public.unidade_do_plano(c.v_codigo) = p_aba
  ),
  ligacoes as materialized (
    select ci.natureza as v_natureza_do_plano, ci.item as v_item, cat.id as v_categoria_id, cat.nome as v_categoria,
           public.slug_da_categoria(cat.nome) as v_slug
      from public.categoria_do_item ci
      join public.categorias cat on cat.id = ci.categoria_id
  ),
  marcada as (
    select b.*, l.v_categoria_id, coalesce(l.v_categoria, 'Sem categoria') as v_categoria,
           coalesce(l.v_slug, 'sem-categoria') as v_slug,
           b.v_raiz = '0' or coalesce(l.v_slug in ('transferencia', 'transicao-de-sistema'), false) as v_fora,
           b.v_raiz <> '0' and coalesce(l.v_slug in ('investimento', 'retirada'), false) as v_abaixo
      from base b
      left join ligacoes l on l.v_natureza_do_plano = b.v_natureza_do_plano and l.v_item = b.v_item
  )
  select m.v_natureza, m.situacao in ('PAGAR', 'RECEBER'), m.situacao in ('PAGA', 'RECEBIDA'), m.data_vencimento,
         m.data_efetivacao, m.v_unidade, m.v_categoria_id, m.v_categoria, m.v_slug,
         case when m.v_raiz = '0' then 'Abertura e fechamento de caixa' when m.v_fora or m.v_abaixo then m.v_categoria end,
         m.v_fora, m.v_abaixo, m.v_valor, m.v_cliente, m.v_tipo, m.id, m.numero, m.conta, m.forma_efetivacao
    from marcada m;
end;
$$;

-- 2. Fluxo de caixa (issue 32): por dia e natureza, sem as contas fora do resultado. Realizado pela data de efetivação;
--    projetado = em aberto com vencimento de hoje em diante; vencido = em aberto com vencimento antes de hoje, numa
--    linha só por natureza (sem dia), de qualquer data. Investimento e retirada vêm marcados (abaixo da linha).
create function public.fluxo_de_caixa(p_aba text, p_de date, p_ate date, p_hoje date default null)
returns table (classe text, dia date, natureza text, abaixo_da_linha boolean, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
begin
  if p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'período inválido: % a %', coalesce(p_de::text, 'null'), coalesce(p_ate::text, 'null');
  end if;
  return query
  with c as materialized (select * from public.contas_do_resultado(p_aba) x where not x.fora)
  select 'realizado', c.data_efetivacao, c.natureza, c.abaixo_da_linha, count(*), sum(c.valor)::text
    from c where c.efetivada and c.data_efetivacao between p_de and p_ate
   group by 2, 3, 4
  union all
  select 'projetado', c.data_vencimento, c.natureza, c.abaixo_da_linha, count(*), sum(c.valor)::text
    from c where c.aberta and c.data_vencimento >= v_hoje and c.data_vencimento between p_de and p_ate
   group by 2, 3, 4
  union all
  select 'vencido', null::date, c.natureza, c.abaixo_da_linha, count(*), sum(c.valor)::text
    from c where c.aberta and c.data_vencimento < v_hoje
   group by 3, 4
   order by 1, 2, 3, 4;
end;
$$;

-- 3. Maiores clientes e fornecedores (issue 34): os 10 maiores por valor efetivado no período, sobre a mesma base da
--    tela de contas (pagas ou recebidas pela data de efetivação), para o total bater com a tela filtrada pelo nome.
--    Paciente fica de fora (ADR-0005); `total_geral` é tudo o que foi pago (ou recebido) no período, paciente inclusive.
create function public.maiores_por_valor(p_natureza text, p_aba text, p_de date, p_ate date, p_quantos int default 10)
returns table (nome text, contas bigint, total text, total_geral text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with f as materialized (
    select x.id, x.fornecedor, x.efetivado
      from public.contas_filtradas(p_natureza, p_aba, p_de, p_ate, 'efetivacao', array['efetivada'], '{}', null) x
  ),
  geral as (select coalesce(sum(f.efetivado), 0) as t from f)
  select f.fornecedor, count(*), sum(f.efetivado)::text, (select g.t from geral g)::text
    from f
    join public.contas_pagar_receber k on k.id = f.id
   where k.tipo_cliente_fornecedor is distinct from 'Paciente' and nullif(btrim(k.cliente_fornecedor), '') is not null
   group by f.fornecedor
   order by sum(f.efetivado) desc, f.fornecedor
   limit greatest(p_quantos, 1);
end;
$$;

-- 4. Movimento por conta corrente (issue 40): o efetivado no período em cada conta do ProDoctor, por natureza. A
--    transferência e a abertura/fechamento de caixa aparecem (são movimento), marcadas como fora do resultado.
create function public.movimento_por_conta_corrente(p_aba text, p_de date, p_ate date)
returns table (conta text, natureza text, fora boolean, abaixo_da_linha boolean, contas bigint, total text)
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(btrim(c.conta), ''), 'Sem conta'), c.natureza, c.fora, c.abaixo_da_linha, count(*),
         sum(c.valor)::text
    from public.contas_do_resultado(p_aba) c
   where c.efetivada and c.data_efetivacao between p_de and p_ate
   group by 1, 2, 3, 4
   order by 1, 2, 3, 4;
$$;

-- 5. Os movimentos de uma conta corrente no período (issue 40), sem paciente: o nome vira o tipo ("Paciente").
create function public.movimentos_da_conta_corrente(p_aba text, p_de date, p_ate date, p_conta text)
returns table (id bigint, data_efetivacao date, natureza text, numero text, categoria text, fornecedor text,
               forma_efetivacao text, valor text, fora boolean, abaixo_da_linha boolean, data_vencimento date)
language sql
stable
set search_path = ''
as $$
  select c.id, c.data_efetivacao, c.natureza, c.numero, c.categoria,
         case when c.tipo_cliente_fornecedor = 'Paciente' then 'Paciente'
              else coalesce(nullif(btrim(c.cliente_fornecedor), ''), c.tipo_cliente_fornecedor) end,
         nullif(btrim(c.forma_efetivacao), ''), c.valor::text, c.fora, c.abaixo_da_linha, c.data_vencimento
    from public.contas_do_resultado(p_aba) c
   where c.efetivada and c.data_efetivacao between p_de and p_ate
     and coalesce(nullif(btrim(c.conta), ''), 'Sem conta') = p_conta
   order by c.data_efetivacao, c.id;
$$;

revoke execute on function public.contas_do_resultado(text) from public, anon, authenticated;
grant execute on function public.contas_do_resultado(text) to service_role;
revoke execute on function public.fluxo_de_caixa(text, date, date, date) from public, anon, authenticated;
grant execute on function public.fluxo_de_caixa(text, date, date, date) to service_role;
revoke execute on function public.maiores_por_valor(text, text, date, date, int) from public, anon, authenticated;
grant execute on function public.maiores_por_valor(text, text, date, date, int) to service_role;
revoke execute on function public.movimento_por_conta_corrente(text, date, date) from public, anon, authenticated;
grant execute on function public.movimento_por_conta_corrente(text, date, date) to service_role;
revoke execute on function public.movimentos_da_conta_corrente(text, date, date, text) from public, anon, authenticated;
grant execute on function public.movimentos_da_conta_corrente(text, date, date, text) to service_role;
