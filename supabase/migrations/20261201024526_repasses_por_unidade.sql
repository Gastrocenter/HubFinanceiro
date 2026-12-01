-- Issue 13 (revisão): na aba Todas, resumo_repasses também devolve uma linha por unidade do convênio (Stella Central,
-- Albert Sabin, Sem unidade), como a receita. Cada título entra numa unidade com as linhas dos convênios dela,
-- somadas exato e arredondadas uma vez; é a mesma parte que a aba da unidade mostra. O resto é igual à versão de
-- 20261201022412_unidade_do_convenio.sql.
create or replace function public.resumo_repasses(p_mes text, p_aba text default 'todas')
returns table (agrupamento text, numero_repasse text, data_repasse date, profissional_id bigint, nome text, eh_medico boolean,
               titulos bigint, linhas bigint, total_exato text, total_centavos text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with parciais as (
    -- A parte de cada título em cada unidade do convênio.
    select t.id as titulo_id, c.unidade, count(*) as linhas, sum(r.valor_repassado_medico) as total_exato,
           (round(sum(r.valor_repassado_medico), 2) * 100)::bigint as total_centavos
      from public.titulos_repasse t
      join public.repasses r on r.empresa = t.empresa and r.numero_repasse = t.numero_repasse
                            and r.nome_profissional_origem = t.nome_profissional_origem and r.visto_na_ultima_sync
      left join public.convenios c on c.id = r.convenio_id
     where t.mes = p_mes and t.ativo
     group by t.id, c.unidade
  ),
  titulos as (
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, t.linhas::bigint as linhas,
           t.total_exato, t.total_centavos
      from public.titulos_repasse t
     where t.mes = p_mes and t.ativo and p_aba = 'todas'
    union all
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, pc.linhas, pc.total_exato,
           pc.total_centavos
      from parciais pc join public.titulos_repasse t on t.id = pc.titulo_id
     where p_aba <> 'todas' and public.convenio_na_aba(pc.unidade, p_aba)
  ),
  base as (
    select t.*, p.nome as nome_cadastro, p.eh_medico,
           coalesce('id:' || t.profissional_id, 'nome:' || t.nome_profissional_origem) as grupo
      from titulos t left join public.profissionais p on p.id = t.profissional_id
  )
  select x.agrupamento, x.numero_repasse, x.data_repasse, x.profissional_id, x.nome, x.eh_medico, x.titulos, x.linhas,
         x.total_exato::text, x.total_centavos::text
    from (
      select 'total' as agrupamento, null::text as numero_repasse, null::date as data_repasse, null::bigint as profissional_id,
             'Total' as nome, null::boolean as eh_medico, count(*) as titulos, coalesce(sum(b.linhas), 0)::bigint as linhas,
             coalesce(sum(b.total_exato), 0) as total_exato, coalesce(sum(b.total_centavos), 0) as total_centavos
        from base b
      union all
      select 'unidade', null, null, null,
             case pc.unidade when 'stella' then 'Stella Central' when 'sabin' then 'Albert Sabin' else 'Sem unidade' end,
             null, count(*), sum(pc.linhas)::bigint, sum(pc.total_exato), sum(pc.total_centavos)
        from parciais pc
       where p_aba = 'todas'
       group by pc.unidade
      union all
      select 'profissional', null, null, max(b.profissional_id), coalesce(max(b.nome_cadastro), max(b.nome_profissional_origem)),
             bool_and(b.eh_medico), count(*), sum(b.linhas)::bigint, sum(b.total_exato), sum(b.total_centavos)
        from base b group by b.grupo
      union all
      select 'titulo', b.numero_repasse, b.data_repasse, b.profissional_id, coalesce(b.nome_cadastro, b.nome_profissional_origem),
             b.eh_medico, 1, b.linhas, b.total_exato, b.total_centavos
        from base b
    ) x
   order by x.total_centavos desc, x.total_exato desc, x.data_repasse, x.numero_repasse, x.nome;
end;
$$;
