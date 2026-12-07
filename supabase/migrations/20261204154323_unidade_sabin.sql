-- A unidade Albert Sabin passa a se chamar só "Sabin" nas telas (pedido do usuário em 04/12/2026). O código da
-- unidade continua 'sabin'. Muda o nome do app do Omie e o rótulo das duas funções que devolvem o nome da unidade;
-- o resto de resumo_receita e resumo_repasses é igual à versão atual do banco.

update public.omie_apps set nome = 'Sabin' where codigo = 'sabin';

create or replace function public.resumo_receita(p_mes text, p_aba text default 'todas'::text)
returns table(agrupamento text, id bigint, nome text, eh_medico boolean, linhas bigint, bruto text, glosa text, recuperado text, liquido text)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with base as (
    select r.profissional_id, c.unidade,
           coalesce(r.valor_total, 0) as b, coalesce(r.valor_glosa, 0) as g, coalesce(r.valor_recuperado, 0) as rc
      from public.recebiveis r left join public.convenios c on c.id = r.convenio_id
     where r.mes = p_mes and r.visto_na_ultima_sync and public.convenio_na_aba(c.unidade, p_aba)
  )
  select 'total', null::bigint, 'Total', null::boolean, count(*), sum(b)::text, sum(g)::text, sum(rc)::text,
         (sum(b) - sum(g) + sum(rc))::text
    from base
  union all
  select 'unidade', null::bigint,
         case base.unidade when 'stella' then 'Stella Central' when 'sabin' then 'Sabin' else 'Sem unidade' end,
         null::boolean, count(*), sum(b)::text, sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base group by base.unidade
  union all
  select 'profissional', p.id, coalesce(p.nome, 'Sem profissional no de-para'), p.eh_medico, count(*), sum(b)::text,
         sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base left join public.profissionais p on p.id = base.profissional_id group by p.id, p.nome, p.eh_medico;
end;
$function$;

create or replace function public.resumo_repasses(p_mes text, p_aba text default 'todas'::text)
returns table(agrupamento text, numero_repasse text, data_repasse date, profissional_id bigint, nome text, eh_medico boolean, titulos bigint, linhas bigint, total_exato text, total_centavos text)
language plpgsql
stable
set search_path to ''
as $function$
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
             case pc.unidade when 'stella' then 'Stella Central' when 'sabin' then 'Sabin' else 'Sem unidade' end,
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
$function$;
