-- Issues 35, 36 e 37: médicos, convênios e repasse no layout do finora. Mesmas bases do resumo_receita (atendimentos
-- vistos na última sincronização, aba pela unidade do convênio) e do resumo_repasses (títulos ativos, linhas vistas).
-- Sem paciente (ADR-0005). Dinheiro somado em numeric exato e devolvido como texto (ADR-0004).

-- 1. Produção por profissional num intervalo de meses (issue 35). A linha 'total' traz os dias com atendimento do
--    período (para a média por dia); cada 'profissional' traz os dias em que ele atendeu. Os grupos particionam a mesma
--    base, então somam o total, que é o da tela de receita quando o intervalo é um mês.
create function public.producao_por_profissional(p_mes_de text, p_mes_ate text, p_aba text default 'todas')
returns table (agrupamento text, profissional_id bigint, nome text, eh_medico boolean, especialidade text,
               procedimentos bigint, dias bigint, bruto text, glosa text, recuperado text, liquido text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  if p_mes_de is null or p_mes_ate is null or p_mes_de > p_mes_ate then
    raise exception 'intervalo de meses inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  with base as (
    select r.profissional_id, r.nome_profissional_origem, nullif(btrim(r.especialidade_profissional), '') as esp, r.data,
           coalesce(r.valor_total, 0) as b, coalesce(r.valor_glosa, 0) as g, coalesce(r.valor_recuperado, 0) as rc
      from public.recebiveis r left join public.convenios c on c.id = r.convenio_id
     where r.mes between p_mes_de and p_mes_ate and r.visto_na_ultima_sync and public.convenio_na_aba(c.unidade, p_aba)
  )
  select 'total', null::bigint, 'Total', null::boolean, null::text, count(*), count(distinct base.data), sum(b)::text,
         sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base
  having count(*) > 0
  union all
  select 'profissional', max(base.profissional_id), coalesce(max(p.nome), max(base.nome_profissional_origem)),
         bool_and(p.eh_medico), mode() within group (order by base.esp), count(*), count(distinct base.data),
         sum(b)::text, sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base left join public.profissionais p on p.id = base.profissional_id
   group by coalesce('id:' || base.profissional_id, 'nome:' || base.nome_profissional_origem);
end;
$$;

-- 2. A página de um profissional (issue 35): por mês, por dia da semana (ISO: 1 = segunda) e os procedimentos mais
--    feitos. No dia da semana, `dias` conta só os dias em que ele atendeu, para a média por dia.
create function public.producao_do_profissional(p_profissional_id bigint, p_mes_de text, p_mes_ate text,
                                                p_aba text default 'todas')
returns table (agrupamento text, chave text, procedimentos bigint, dias bigint, bruto text, glosa text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with base as (
    select r.mes, r.data, coalesce(nullif(btrim(r.descricao_procedimento), ''), r.codigo_procedimento, '—') as proc,
           coalesce(r.valor_total, 0) as b, coalesce(r.valor_glosa, 0) as g
      from public.recebiveis r left join public.convenios c on c.id = r.convenio_id
     where r.profissional_id = p_profissional_id and r.mes between p_mes_de and p_mes_ate and r.visto_na_ultima_sync
       and public.convenio_na_aba(c.unidade, p_aba)
  ),
  mais_feitos as (
    select base.proc, count(*) as n, sum(b) as sb, sum(g) as sg from base group by base.proc
     order by count(*) desc, sum(b) desc, base.proc limit 10
  )
  select 'mes', base.mes, count(*), count(distinct base.data), sum(b)::text, sum(g)::text from base group by base.mes
  union all
  select 'dia_semana', extract(isodow from base.data)::int::text, count(*), count(distinct base.data), sum(b)::text,
         sum(g)::text
    from base where base.data is not null group by 1, 2
  union all
  select 'procedimento', m.proc, m.n, null::bigint, m.sb::text, m.sg::text from mais_feitos m;
end;
$$;

-- 3. Convênios no mês (issue 36): a produção de cada convênio e o que ele ainda deve. "A receber" são as contas a
--    receber em aberto de tipo Convênio com o nome do cadastro (o nome bate em todas as contas, conferido em 03/12/2026),
--    de qualquer vencimento. Convênio sem produção no mês, mas com conta em aberto, também entra.
create function public.producao_por_convenio(p_mes text, p_aba text default 'todas')
returns table (convenio_id bigint, nome text, unidade text, procedimentos bigint, bruto text, glosa text, recuperado text,
               liquido text, a_receber text, contas_a_receber bigint)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with prod as (
    select r.convenio_id as id, count(*) as n, sum(coalesce(r.valor_total, 0)) as b, sum(coalesce(r.valor_glosa, 0)) as g,
           sum(coalesce(r.valor_recuperado, 0)) as rc
      from public.recebiveis r left join public.convenios c on c.id = r.convenio_id
     where r.mes = p_mes and r.visto_na_ultima_sync and public.convenio_na_aba(c.unidade, p_aba)
     group by r.convenio_id
  ),
  aberto as (
    select v.id, count(*) as n, sum(coalesce(k.credito_valor, 0) + coalesce(k.debito_valor, 0)) as valor
      from public.contas_pagar_receber k
      join public.convenios v on lower(btrim(v.nome)) = lower(btrim(k.cliente_fornecedor))
     where k.visto_na_ultima_sync and k.situacao = 'RECEBER' and k.tipo_cliente_fornecedor = 'Convênio'
       and public.convenio_na_aba(v.unidade, p_aba)
     group by v.id
  )
  select coalesce(p.id, a.id), coalesce(c.nome, 'Sem convênio'), c.unidade, coalesce(p.n, 0), coalesce(p.b, 0)::text,
         coalesce(p.g, 0)::text, coalesce(p.rc, 0)::text, (coalesce(p.b, 0) - coalesce(p.g, 0) + coalesce(p.rc, 0))::text,
         coalesce(a.valor, 0)::text, coalesce(a.n, 0)
    from prod p
    full join aberto a on a.id = p.id
    left join public.convenios c on c.id = coalesce(p.id, a.id)
   order by coalesce(p.b, 0) desc, coalesce(a.valor, 0) desc, c.nome;
end;
$$;

-- 4. A página de um convênio (issue 36), mês a mês num intervalo: produção, recebido (contas a receber do convênio
--    efetivadas no mês, pelo valor efetivado) e o repasse dos lotes do mês sobre os atendimentos dele (como o
--    resumo_repasses: títulos ativos do mês, linhas vistas), arredondado uma vez por mês.
create function public.resumo_do_convenio(p_convenio_id bigint, p_mes_de text, p_mes_ate text)
returns table (mes text, procedimentos bigint, bruto text, glosa text, recuperado text, recebido text, repasse_centavos text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with meses as (
    select to_char(m, 'YYYY-MM') as mes
      from generate_series(to_date(p_mes_de || '-01', 'YYYY-MM-DD'), to_date(p_mes_ate || '-01', 'YYYY-MM-DD'),
                           interval '1 month') m
  ),
  prod as (
    select r.mes, count(*) as n, sum(coalesce(r.valor_total, 0)) as b, sum(coalesce(r.valor_glosa, 0)) as g,
           sum(coalesce(r.valor_recuperado, 0)) as rc
      from public.recebiveis r
     where r.convenio_id = p_convenio_id and r.mes between p_mes_de and p_mes_ate and r.visto_na_ultima_sync
     group by r.mes
  ),
  recebido as (
    select to_char(k.data_efetivacao, 'YYYY-MM') as mes,
           sum(coalesce(k.credito_valor_efetivacao, 0) + coalesce(k.debito_valor_efetivacao, 0)) as valor
      from public.contas_pagar_receber k
      join public.convenios v on v.id = p_convenio_id and lower(btrim(v.nome)) = lower(btrim(k.cliente_fornecedor))
     where k.visto_na_ultima_sync and k.situacao = 'RECEBIDA' and k.tipo_cliente_fornecedor = 'Convênio'
       and to_char(k.data_efetivacao, 'YYYY-MM') between p_mes_de and p_mes_ate
     group by 1
  ),
  repasse as (
    select t.mes, (round(sum(rp.valor_repassado_medico), 2) * 100)::bigint as centavos
      from public.titulos_repasse t
      join public.repasses rp on rp.empresa = t.empresa and rp.numero_repasse = t.numero_repasse
                             and rp.nome_profissional_origem = t.nome_profissional_origem and rp.visto_na_ultima_sync
     where t.ativo and t.mes between p_mes_de and p_mes_ate and rp.convenio_id = p_convenio_id
     group by t.mes
  )
  select m.mes, coalesce(p.n, 0), coalesce(p.b, 0)::text, coalesce(p.g, 0)::text, coalesce(p.rc, 0)::text,
         coalesce(rb.valor, 0)::text, coalesce(rp.centavos, 0)::text
    from meses m
    left join prod p on p.mes = m.mes
    left join recebido rb on rb.mes = m.mes
    left join repasse rp on rp.mes = m.mes
   order by m.mes;
end;
$$;

-- 5. As contas a receber em aberto de um convênio (issue 36), da que vence primeiro à última.
create function public.contas_do_convenio(p_convenio_id bigint, p_hoje date default null)
returns table (id bigint, numero text, data_vencimento date, valor text, vencida boolean, item text)
language sql
stable
set search_path = ''
as $$
  select k.id, k.numero, k.data_vencimento, (coalesce(k.credito_valor, 0) + coalesce(k.debito_valor, 0))::text,
         k.data_vencimento < coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date),
         public.item_sem_unidade(k.nome_grupo_receita_despesa)
    from public.contas_pagar_receber k
    join public.convenios v on v.id = p_convenio_id and lower(btrim(v.nome)) = lower(btrim(k.cliente_fornecedor))
   where k.visto_na_ultima_sync and k.situacao = 'RECEBER' and k.tipo_cliente_fornecedor = 'Convênio'
   order by k.data_vencimento nulls last, k.id;
$$;

-- 6. A lista de procedimentos (issue 38) ganha o filtro por convênio, para as glosas do período na página do convênio
--    (issue 36). O resto é igual a 20261203102242_listar_procedimentos.sql.
drop function public.listar_procedimentos(text, text, text);
create function public.listar_procedimentos(p_mes text, p_aba text default 'todas', p_filtro text default 'todos',
                                            p_convenio_id bigint default null)
returns table (id bigint, data date, procedimento text, profissional text, convenio text, quantidade text, bruto text,
               glosa text, recuperado text, total_linhas bigint, total_bruto text, total_glosa text,
               total_recuperado text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  if p_filtro is null or p_filtro not in ('todos', 'glosa', 'recuperado') then
    raise exception 'filtro inválido: %', coalesce(p_filtro, 'null');
  end if;

  return query
  with base as (
    select r.id, r.data,
           coalesce(nullif(btrim(r.descricao_procedimento), ''), r.codigo_procedimento, '—') as v_procedimento,
           coalesce(p.nome, nullif(btrim(r.nome_profissional_origem), ''), 'Sem profissional') as v_profissional,
           coalesce(c.nome, nullif(btrim(r.nome_convenio_origem), ''), 'Sem convênio') as v_convenio,
           r.quantidade,
           coalesce(r.valor_total, 0) as b, coalesce(r.valor_glosa, 0) as g, coalesce(r.valor_recuperado, 0) as rc
      from public.recebiveis r
      left join public.convenios c on c.id = r.convenio_id
      left join public.profissionais p on p.id = r.profissional_id
     where r.mes = p_mes and r.visto_na_ultima_sync and public.convenio_na_aba(c.unidade, p_aba)
       and (p_convenio_id is null or r.convenio_id = p_convenio_id)
       and case p_filtro when 'glosa' then coalesce(r.valor_glosa, 0) <> 0
                         when 'recuperado' then coalesce(r.valor_recuperado, 0) <> 0
                         else true end
  )
  select x.id, x.data, x.v_procedimento, x.v_profissional, x.v_convenio, x.quantidade::text, x.b::text, x.g::text,
         x.rc::text, count(*) over (), (sum(x.b) over ())::text, (sum(x.g) over ())::text, (sum(x.rc) over ())::text
    from base x
   order by x.data desc nulls last, x.id;
end;
$$;

-- 7. As contas a pagar ligadas a lotes de repasse pelo número do lote (`num_repasse`, issue 37). Em 03/12/2026 nenhuma
--    conta trazia o número: a tela mostra todo título como "sem conta" até o ProDoctor preencher. Somado por lote, porque
--    uma conta pode pagar o lote inteiro.
create function public.contas_dos_lotes(p_lotes text[])
returns table (num_repasse text, contas bigint, pagas bigint, valor text, efetivado text, ultima_efetivacao date)
language sql
stable
set search_path = ''
as $$
  select btrim(k.num_repasse), count(*), count(*) filter (where k.situacao = 'PAGA'),
         sum(coalesce(k.debito_valor, 0) + coalesce(k.credito_valor, 0))::text,
         sum(coalesce(k.debito_valor_efetivacao, 0) + coalesce(k.credito_valor_efetivacao, 0))::text, max(k.data_efetivacao)
    from public.contas_pagar_receber k
   where k.visto_na_ultima_sync and public.natureza_da_conta(k.situacao) = 'pagar'
     and btrim(k.num_repasse) = any (p_lotes)
   group by btrim(k.num_repasse);
$$;

-- 8. O demonstrativo de repasse de um profissional no mês (issue 37): as linhas dos títulos do mês, na aba, sem
--    paciente. Cada título soma o mesmo que a linha dele no resumo_repasses quando arredondado uma vez.
create function public.demonstrativo_de_repasse(p_mes text, p_aba text, p_profissional_id bigint,
                                                p_nome_origem text default null)
returns table (numero_repasse text, data_repasse date, data date, procedimento text, convenio text, funcao text,
               base_bruta text, imposto text, valor_repassado text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  select t.numero_repasse, t.data_repasse, rp.data,
         coalesce(nullif(btrim(rp.descricao_procedimento), ''), rp.codigo_procedimento, '—'),
         coalesce(c.nome, nullif(btrim(rp.nome_convenio_origem), ''), 'Sem convênio'), rp.funcao_repasse,
         coalesce(rp.base_calculo_bruto, 0)::text, coalesce(rp.valor_imposto, 0)::text,
         coalesce(rp.valor_repassado_medico, 0)::text
    from public.titulos_repasse t
    join public.repasses rp on rp.empresa = t.empresa and rp.numero_repasse = t.numero_repasse
                           and rp.nome_profissional_origem = t.nome_profissional_origem and rp.visto_na_ultima_sync
    left join public.convenios c on c.id = rp.convenio_id
   where t.mes = p_mes and t.ativo
     and (case when p_profissional_id is not null then t.profissional_id = p_profissional_id
               else t.profissional_id is null and t.nome_profissional_origem = p_nome_origem end)
     and (p_aba = 'todas' or public.convenio_na_aba(c.unidade, p_aba))
   order by t.data_repasse, t.numero_repasse, rp.data, rp.id;
end;
$$;

revoke execute on function public.producao_por_profissional(text, text, text) from public, anon, authenticated;
grant execute on function public.producao_por_profissional(text, text, text) to service_role;
revoke execute on function public.producao_do_profissional(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.producao_do_profissional(bigint, text, text, text) to service_role;
revoke execute on function public.producao_por_convenio(text, text) from public, anon, authenticated;
grant execute on function public.producao_por_convenio(text, text) to service_role;
revoke execute on function public.resumo_do_convenio(bigint, text, text) from public, anon, authenticated;
grant execute on function public.resumo_do_convenio(bigint, text, text) to service_role;
revoke execute on function public.contas_do_convenio(bigint, date) from public, anon, authenticated;
grant execute on function public.contas_do_convenio(bigint, date) to service_role;
revoke execute on function public.listar_procedimentos(text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.listar_procedimentos(text, text, text, bigint) to service_role;
revoke execute on function public.contas_dos_lotes(text[]) from public, anon, authenticated;
grant execute on function public.contas_dos_lotes(text[]) to service_role;
revoke execute on function public.demonstrativo_de_repasse(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.demonstrativo_de_repasse(text, text, bigint, text) to service_role;
