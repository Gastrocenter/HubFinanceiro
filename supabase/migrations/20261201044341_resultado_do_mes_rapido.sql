-- /painel estourava os 8 s do PostgREST: resultado_do_mes levava de 4 a 7 s por chamada (o painel faz duas em
-- paralelo). As funções com `set search_path` não são embutidas pelo Postgres e eram chamadas dentro da junção com
-- as categorias, para toda conta do histórico. Agora: primeiro classifica e filtra as contas, depois calcula as
-- chaves só das que entram (materializadas) e por fim junta por igualdade simples.
-- Mesma assinatura e mesmas regras de 20261201032705_resultado_do_mes_revisao.sql.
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
  perform public.validar_aba(p_aba);
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mês inválido: %', coalesce(p_mes, 'null');
  end if;
  v_fim := (to_date(p_mes || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date;

  return query
  with classificadas as materialized (
    select c.situacao, c.grupo_receita_despesa as v_codigo, c.nome_grupo_receita_despesa as v_nome,
           case
             when c.situacao in ('PAGA', 'RECEBIDA') and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes then 'realizado'
             when c.situacao in ('PAGAR', 'RECEBER') and c.data_vencimento < v_hoje and c.data_vencimento <= v_fim then 'vencido'
             when c.situacao in ('PAGAR', 'RECEBER') and to_char(c.data_vencimento, 'YYYY-MM') = p_mes then 'a_vencer'
           end as v_classe,
           case when c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor
      from public.contas_pagar_receber c
     where c.visto_na_ultima_sync
       and c.situacao in ('PAGAR', 'PAGA', 'RECEBER', 'RECEBIDA')
  ),
  base as materialized (
    select public.natureza_da_conta(c.situacao) as v_natureza,
           split_part(btrim(c.v_codigo), '.', 1) as v_raiz,
           public.natureza_do_plano(c.v_codigo) as v_natureza_do_plano,
           public.item_sem_unidade(c.v_nome) as v_item,
           c.v_classe, c.v_valor
      from classificadas c
     where c.v_classe is not null
       and (p_aba = 'todas' or public.unidade_do_plano(c.v_codigo) = p_aba)
  ),
  ligacoes as materialized (
    select ci.natureza as v_natureza_do_plano, ci.item as v_item, cat.nome as v_categoria,
           public.slug_da_categoria(cat.nome) as v_slug
      from public.categoria_do_item ci
      join public.categorias cat on cat.id = ci.categoria_id
  )
  select b.v_natureza, b.v_classe,
         case when b.v_raiz = '0' then 'Abertura e fechamento de caixa'
              when l.v_slug in ('transferencia', 'transicao-de-sistema', 'investimento', 'retirada') then l.v_categoria
         end,
         b.v_raiz <> '0' and coalesce(l.v_slug in ('investimento', 'retirada'), false),
         count(*), sum(b.v_valor)::text
    from base b
    left join ligacoes l on l.v_natureza_do_plano = b.v_natureza_do_plano and l.v_item = b.v_item
   group by 1, 2, 3, 4
   order by 1, 2, 3;
end;
$$;

revoke execute on function public.resultado_do_mes(text, text, date) from public, anon, authenticated;
grant execute on function public.resultado_do_mes(text, text, date) to service_role;
