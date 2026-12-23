-- Issue 50: a unidade de cada conta no DRE, com a regra confirmada pelo Yuri em 23/12/2026 (docs/convenios/README.md):
-- os convênios da Albert Sabin, exceto o CEDPlan, pagam na Stella Central, que repassa à Sabin no dia 20 do mês seguinte
-- ("Repasse Insumos e Honorários Unidade Sabin"); a filial paga os médicos da Sabin.
-- 1. Recebimento de convênio da Sabin que caiu em conta que não é da Filial conta na Stella: o dinheiro entrou na
--    Stella, e chega à Sabin pelo repasse. O CEDPlan paga na Filial e fica na Sabin.
-- 2. O repasse entre unidades (o recebimento da Sabin vindo da "Gastrocenter Stella" nos grupos de receita operacional,
--    e o "Repasse Insumos e Honorários Unidade Sabin" da Stella) é dinheiro passando de uma unidade para a outra: no
--    caixa, entra nas abas Sabin e Stella e sai da aba Todas; na competência, sai de todas as abas, porque cada unidade
--    já tem a própria produção.
-- Os outros acertos entre as unidades (INSS, FGTS, software que uma paga pela outra) são rateio de despesa e ficam como
-- estão, pela unidade do plano de contas.
create or replace function public.contas_do_dre_por_unidade(p_aba text)
returns table (id bigint, natureza text, efetivada boolean, data_efetivacao date, data_vencimento date, numero text,
               item text, grupo text, cliente_fornecedor text, tipo_cliente_fornecedor text, valor numeric,
               entre_unidades boolean)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with marcada as (
    select c.id, c.natureza, c.efetivada, c.data_efetivacao, c.data_vencimento, c.numero, c.item, g.grupo,
           c.cliente_fornecedor, c.tipo_cliente_fornecedor, c.valor,
           case when c.natureza = 'receber' and c.unidade = 'sabin' and c.tipo_cliente_fornecedor = 'Convênio'
                     and c.efetivada and coalesce(c.conta, '') not ilike '%(filial)%'
                then 'stella' else c.unidade end as unidade_no_dre,
           coalesce((c.natureza = 'receber' and c.unidade = 'sabin'
                     and btrim(c.cliente_fornecedor) ilike 'gastrocenter stella'
                     and g.grupo = 'receita_operacional')
                    or (c.natureza = 'pagar' and c.item = 'Repasse Insumos e Honorários Unidade Sabin'), false)
             as entre_unidades
      from public.contas_do_resultado('todas') c
      left join public.grupo_do_item g on g.natureza = c.natureza_do_plano and g.item = c.item
     where not c.fora
  )
  select m.id, m.natureza, m.efetivada, m.data_efetivacao, m.data_vencimento, m.numero, m.item, m.grupo,
         m.cliente_fornecedor, m.tipo_cliente_fornecedor, m.valor, m.entre_unidades
    from marcada m
   where p_aba = 'todas' or m.unidade_no_dre = p_aba;
end;
$$;

create or replace function public.dre_do_periodo(p_aba text, p_mes_de text, p_mes_ate text)
returns table (mes text, grupo text, item text, natureza text, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_mes_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_de > p_mes_ate then
    raise exception 'período inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  select to_char(c.data_efetivacao, 'YYYY-MM'), c.grupo, c.item, c.natureza, count(*), sum(c.valor)::text
    from public.contas_do_dre_por_unidade(p_aba) c
   where c.efetivada and to_char(c.data_efetivacao, 'YYYY-MM') between p_mes_de and p_mes_ate
     and (p_aba <> 'todas' or not c.entre_unidades)
   group by 1, 2, 3, 4
   order by 1, 2, 3, 4;
end;
$$;

create or replace function public.contas_do_dre(p_aba text, p_mes text, p_grupo text, p_item text default null)
returns table (id bigint, data_efetivacao date, data_vencimento date, natureza text, numero text, item text,
               fornecedor text, valor text)
language sql
stable
set search_path = ''
as $$
  select c.id, c.data_efetivacao, c.data_vencimento, c.natureza, c.numero, c.item,
         case when c.tipo_cliente_fornecedor = 'Paciente' then 'Paciente'
              else coalesce(nullif(btrim(c.cliente_fornecedor), ''), c.tipo_cliente_fornecedor) end,
         c.valor::text
    from public.contas_do_dre_por_unidade(p_aba) c
   where c.efetivada and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes
     and (p_aba <> 'todas' or not c.entre_unidades)
     and coalesce(c.grupo, 'sem-grupo') = p_grupo and (p_item is null or c.item = p_item)
   order by c.data_efetivacao, c.id;
$$;

-- Igual à versão de 20261223144301, com as contas lidas de `contas_do_dre_por_unidade` e sem o repasse entre unidades.
create or replace function public.dre_por_competencia(p_aba text, p_mes_de text, p_mes_ate text)
returns table(mes text, grupo text, item text, natureza text, contas bigint, total text)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
begin
  if p_mes_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_de > p_mes_ate then
    raise exception 'período inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  with producao as (
    select r.mes, count(*) as n, sum(coalesce(r.valor_total, 0) - coalesce(r.valor_glosa, 0) + coalesce(r.valor_recuperado, 0)) as v
      from public.recebiveis r
      left join public.convenios c on c.id = r.convenio_id
     where r.visto_na_ultima_sync
       and r.mes between p_mes_de and p_mes_ate
       and public.convenio_na_aba(c.unidade, p_aba)
       and coalesce(c.nome, '') not ilike '%pagto direto%'
     group by r.mes
  ),
  repasse as (
    select to_char(rp.data, 'YYYY-MM') as mes, count(*) as n, sum(coalesce(rp.valor_repassado_medico, 0)) as v
      from public.repasses rp
      left join public.convenios c on c.id = rp.convenio_id
     where rp.visto_na_ultima_sync
       and to_char(rp.data, 'YYYY-MM') between p_mes_de and p_mes_ate
       and public.convenio_na_aba(c.unidade, p_aba)
       and coalesce(c.nome, rp.nome_convenio_origem, '') not ilike '%unimed%'
     group by 1
  ),
  contas as (
    select to_char(k.data_inclusao, 'YYYY-MM') as mes, c.grupo, c.item, c.natureza, count(*) as n, sum(c.valor) as v
      from public.contas_do_dre_por_unidade(p_aba) c
      join public.contas_pagar_receber k on k.id = c.id
     where not c.entre_unidades
       and to_char(k.data_inclusao, 'YYYY-MM') between p_mes_de and p_mes_ate
       and not (c.natureza = 'receber' and c.tipo_cliente_fornecedor in ('Convênio', 'Paciente')
                and coalesce(c.grupo, 'receita_operacional') in ('receita_operacional', 'receitas_nao_operacionais'))
       and not (c.natureza = 'pagar' and c.item = 'Repasse Honorários Médicos')
     group by 1, 2, 3, 4
  )
  select p.mes, 'receita_operacional'::text, 'Receita da produção'::text, 'receber'::text, p.n, p.v::text from producao p
  union all
  select r.mes,
         (select g.grupo from public.grupo_do_item g where g.item = 'Repasse Honorários Médicos' order by g.natureza limit 1),
         'Repasse Honorários Médicos'::text, 'pagar'::text, r.n, r.v::text
    from repasse r
  union all
  select k.mes, k.grupo, k.item, k.natureza, k.n, k.v::text from contas k
  order by 1, 2, 3, 4;
end;
$function$;

revoke all on function public.contas_do_dre_por_unidade(text) from public, anon, authenticated;
grant execute on function public.contas_do_dre_por_unidade(text) to service_role;
revoke execute on function public.dre_do_periodo(text, text, text) from public, anon, authenticated;
grant execute on function public.dre_do_periodo(text, text, text) to service_role;
revoke execute on function public.contas_do_dre(text, text, text, text) from public, anon, authenticated;
grant execute on function public.contas_do_dre(text, text, text, text) to service_role;
revoke all on function public.dre_por_competencia(text, text, text) from public, anon, authenticated;
grant execute on function public.dre_por_competencia(text, text, text) to service_role;
