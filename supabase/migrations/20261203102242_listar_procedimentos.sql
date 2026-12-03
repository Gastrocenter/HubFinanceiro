-- Issue 38: a lista de procedimentos da tela de receita, no mês e na aba, com o filtro de glosa. Mesma base do
-- resumo_receita (visto na última sincronização, aba pela unidade do convênio). Sem paciente (ADR-0005): só data,
-- procedimento, profissional, convênio e valores. Dinheiro como texto (ADR-0004). Os totais do filtro vêm em cada
-- linha (janela sobre o conjunto inteiro), para a tela ler uma página por .range() e ainda mostrar a soma de tudo.
create function public.listar_procedimentos(p_mes text, p_aba text default 'todas', p_filtro text default 'todos')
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

revoke execute on function public.listar_procedimentos(text, text, text) from public, anon, authenticated;
grant execute on function public.listar_procedimentos(text, text, text) to service_role;
