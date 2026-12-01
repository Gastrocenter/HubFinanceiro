-- Issue 16: resultado do mês para o destaque do painel, somado em numeric exato, por aba e mês.
-- Uma linha por (natureza, classe, motivo):
--   realizado = paga ou recebida com data de efetivação no mês (valor efetivado);
--   a_vencer  = em aberto com vencimento no mês, de hoje em diante (valor da conta);
--   vencido   = em aberto com vencimento no mês, antes de hoje.
-- motivo não nulo = fora do destaque (decisões de 28/11/2026): raiz 0 (abertura e fechamento de caixa), Transferência
-- e Transição de sistema ("Receitas Transição de Sistema"); Investimento e Retirada ficam abaixo da linha. A categoria
-- é a mesma das páginas de contas (item do plano sem o sufixo da unidade). A conta montada em TypeScript
-- (src/contas/resultado.ts) só junta estas linhas.
create function public.resultado_do_mes(p_mes text, p_aba text, p_hoje date default null)
returns table (natureza text, classe text, motivo text, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
begin
  perform public.validar_aba(p_aba);
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mês inválido: %', coalesce(p_mes, 'null');
  end if;

  return query
  with base as (
    select public.natureza_da_conta(c.situacao) as v_natureza,
           split_part(btrim(c.grupo_receita_despesa), '.', 1) as v_raiz,
           cat.nome as v_categoria, public.slug_da_categoria(cat.nome) as v_slug,
           case
             when c.situacao in ('PAGA', 'RECEBIDA') and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes then 'realizado'
             when c.situacao in ('PAGAR', 'RECEBER') and to_char(c.data_vencimento, 'YYYY-MM') = p_mes then
               case when c.data_vencimento >= v_hoje then 'a_vencer' else 'vencido' end
           end as v_classe,
           case when c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor
      from public.contas_pagar_receber c
      left join public.categoria_do_item ci
        on ci.natureza = public.natureza_do_plano(c.grupo_receita_despesa)
       and ci.item = public.item_sem_unidade(c.nome_grupo_receita_despesa)
      left join public.categorias cat on cat.id = ci.categoria_id
     where c.visto_na_ultima_sync
       and public.natureza_da_conta(c.situacao) in ('pagar', 'receber')
       and (p_aba = 'todas' or public.unidade_do_plano(c.grupo_receita_despesa) = p_aba)
  )
  select b.v_natureza, b.v_classe,
         case when b.v_raiz = '0' then 'Abertura e fechamento de caixa'
              when b.v_slug in ('transferencia', 'transicao-de-sistema', 'investimento', 'retirada') then b.v_categoria
         end,
         count(*), sum(b.v_valor)::text
    from base b
   where b.v_classe is not null
   group by 1, 2, 3
   order by 1, 2, 3;
end;
$$;

revoke execute on function public.resultado_do_mes(text, text, date) from public, anon, authenticated;
grant execute on function public.resultado_do_mes(text, text, date) to service_role;
