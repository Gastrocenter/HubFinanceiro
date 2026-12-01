-- contas_do_resultado levava segundos e o PostgREST corta em 8 s: unidade_do_plano, natureza_do_plano e
-- item_sem_unidade são funções SQL com search_path fixo (o planejador não as expande) e rodavam dentro da junção.
-- Aqui as contas e as chaves da ligação são calculadas uma vez, em CTEs materializadas, e a junção vem depois.
-- Mesma saída e mesmas regras de 20261201034530_painel_por_mes_e_categoria.sql.
--
-- ÚNICO lugar com as exclusões do resultado: resultado_do_mes, realizado_por_mes e realizado_por_categoria leem daqui.
--   fora            = raiz 0 (abertura e fechamento de caixa), Transferência e Transição de sistema;
--   abaixo_da_linha = Investimento e Retirada (fora do resultado operacional, dentro da sobra de caixa).
create or replace function public.contas_do_resultado(p_aba text)
returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date,
               unidade text, categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean,
               abaixo_da_linha boolean, valor numeric)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with contas as materialized (
    select c.situacao, c.data_vencimento, c.data_efetivacao,
           c.grupo_receita_despesa as v_codigo, c.nome_grupo_receita_despesa as v_nome,
           case when c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor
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
           c.v_valor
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
         m.v_fora, m.v_abaixo, m.v_valor
    from marcada m;
end;
$$;

-- 20261201044341_resultado_do_mes_rapido.sql tinha copiado as regras para cá; volta a ler de contas_do_resultado.
create or replace function public.resultado_do_mes(p_mes text, p_aba text, p_hoje date default null)
returns table (natureza text, classe text, motivo text, abaixo_da_linha boolean, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_fim date;
begin
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mês inválido: %', coalesce(p_mes, 'null');
  end if;
  v_fim := (to_date(p_mes || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date;

  return query
  with classificada as (
    select c.natureza, c.motivo, c.abaixo_da_linha, c.valor,
           case
             when c.efetivada and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes then 'realizado'
             when c.aberta and c.data_vencimento < v_hoje and c.data_vencimento <= v_fim then 'vencido'
             when c.aberta and to_char(c.data_vencimento, 'YYYY-MM') = p_mes then 'a_vencer'
           end as v_classe
      from public.contas_do_resultado(p_aba) c
  )
  select x.natureza, x.v_classe, x.motivo, x.abaixo_da_linha, count(*), sum(x.valor)::text
    from classificada x
   where x.v_classe is not null
   group by 1, 2, 3, 4
   order by 1, 2, 3;
end;
$$;

revoke execute on function public.contas_do_resultado(text) from public, anon, authenticated;
grant execute on function public.contas_do_resultado(text) to service_role;
revoke execute on function public.resultado_do_mes(text, text, date) from public, anon, authenticated;
grant execute on function public.resultado_do_mes(text, text, date) to service_role;
