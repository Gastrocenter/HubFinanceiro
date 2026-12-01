-- Issues 17 e 18: as exclusões do resultado (issue 16) num lugar só, e as somas do painel por mês e por categoria.

-- Uma linha por conta vista na última sincronização, a pagar ou a receber, já com tudo que o resultado usa:
-- a categoria (a mesma ligação das páginas de contas), o valor que conta (efetivado se paga ou recebida; o da conta se
-- em aberto) e as duas marcas de exclusão:
--   fora            = raiz 0 (abertura e fechamento de caixa), Transferência e Transição de sistema;
--   abaixo_da_linha = Investimento e Retirada (fora do resultado operacional, dentro da sobra de caixa).
-- ÚNICO lugar com essas regras: resultado_do_mes, realizado_por_mes e realizado_por_categoria leem daqui.
create function public.contas_do_resultado(p_aba text)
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
  with base as (
    select public.natureza_da_conta(c.situacao) as v_natureza, c.situacao, c.data_vencimento, c.data_efetivacao,
           public.unidade_do_plano(c.grupo_receita_despesa) as v_unidade,
           split_part(btrim(c.grupo_receita_despesa), '.', 1) as v_raiz,
           cat.id as v_categoria_id, coalesce(cat.nome, 'Sem categoria') as v_categoria,
           case when cat.id is null then 'sem-categoria' else public.slug_da_categoria(cat.nome) end as v_slug,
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
  ),
  marcada as (
    select b.*,
           b.v_raiz = '0' or b.v_slug in ('transferencia', 'transicao-de-sistema') as v_fora,
           b.v_raiz <> '0' and b.v_slug in ('investimento', 'retirada') as v_abaixo
      from base b
  )
  select m.v_natureza, m.situacao in ('PAGAR', 'RECEBER'), m.situacao in ('PAGA', 'RECEBIDA'), m.data_vencimento,
         m.data_efetivacao, m.v_unidade, m.v_categoria_id, m.v_categoria, m.v_slug,
         case when m.v_raiz = '0' then 'Abertura e fechamento de caixa' when m.v_fora or m.v_abaixo then m.v_categoria end,
         m.v_fora, m.v_abaixo, m.v_valor
    from marcada m;
end;
$$;

-- Issue 16 sobre contas_do_resultado: mesma saída e mesmas regras de 20261201032705_resultado_do_mes_revisao.sql.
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

-- Issue 17: entradas e saídas realizadas (pelo mês da efetivação) de p_de a p_ate ("AAAA-MM"), por unidade da conta
-- (stella, sabin ou caixa), só o que entra no resultado operacional: sem `fora` e sem `abaixo_da_linha`, como o
-- realizado do destaque.
create function public.realizado_por_mes(p_aba text, p_de text, p_ate text)
returns table (mes text, unidade text, natureza text, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_de > p_ate then
    raise exception 'período inválido: % a %', coalesce(p_de, 'null'), coalesce(p_ate, 'null');
  end if;
  return query
  select to_char(c.data_efetivacao, 'YYYY-MM'), c.unidade, c.natureza, count(*), sum(c.valor)::text
    from public.contas_do_resultado(p_aba) c
   where c.efetivada and not c.fora and not c.abaixo_da_linha
     and to_char(c.data_efetivacao, 'YYYY-MM') between p_de and p_ate
   group by 1, 2, 3
   order by 1, 2, 3;
end;
$$;

-- Issues 17 e 18: o realizado do mês por categoria (paga ou recebida no mês), sem o que fica `fora`. Investimento e
-- Retirada vêm marcados (`abaixo_da_linha`): a cascata desce com eles até a sobra de caixa; "Para onde vai o dinheiro"
-- os deixa de lado. "Sem categoria" é uma linha como as outras (slug "sem-categoria").
create function public.realizado_por_categoria(p_mes text, p_aba text)
returns table (natureza text, categoria_id bigint, categoria text, categoria_slug text, abaixo_da_linha boolean,
               contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mês inválido: %', coalesce(p_mes, 'null');
  end if;
  return query
  select c.natureza, c.categoria_id, c.categoria, c.categoria_slug, c.abaixo_da_linha, count(*), sum(c.valor)::text
    from public.contas_do_resultado(p_aba) c
   where c.efetivada and not c.fora and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes
   group by 1, 2, 3, 4, 5
   order by c.natureza, sum(c.valor) desc, c.categoria;
end;
$$;

revoke execute on function public.contas_do_resultado(text) from public, anon, authenticated;
grant execute on function public.contas_do_resultado(text) to service_role;
revoke execute on function public.realizado_por_mes(text, text, text) from public, anon, authenticated;
grant execute on function public.realizado_por_mes(text, text, text) to service_role;
revoke execute on function public.realizado_por_categoria(text, text) from public, anon, authenticated;
grant execute on function public.realizado_por_categoria(text, text) to service_role;
