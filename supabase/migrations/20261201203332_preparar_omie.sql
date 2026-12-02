-- Issue 23 (ADR-0006): as planilhas que a contabilidade usa para montar o plano e os cadastros do Omie.
--
-- contas_do_resultado continua o ÚNICO lugar das exclusões. Ela passa a devolver também o cliente ou fornecedor da conta
-- (nome e tipo do ProDoctor), no fim, para as planilhas lerem daqui sem repetir as regras. Muda o tipo de retorno, então
-- é recriada: mesmo corpo de 20261201105013_contas_do_resultado_rapido.sql, mais as duas colunas. Quem a chama
-- (resultado_do_mes, realizado_por_mes, realizado_por_categoria) lê as colunas pelo nome e não muda.
drop function public.contas_do_resultado(text);
create function public.contas_do_resultado(p_aba text)
returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date,
               unidade text, categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean,
               abaixo_da_linha boolean, valor numeric, cliente_fornecedor text, tipo_cliente_fornecedor text)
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
           c.v_valor, c.v_cliente, c.v_tipo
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
         m.v_fora, m.v_abaixo, m.v_valor, m.v_cliente, m.v_tipo
    from marcada m;
end;
$$;

-- Categorias do Hub, proposta para o plano do Omie: o que vai para o Omie (sem Transferência e Transição de sistema, que
-- ficam fora) e o realizado no período, pago e recebido. A linha "Sem categoria" (uma por natureza da conta) avisa o
-- que ainda falta classificar. Pago somado nas linhas = pago realizado do período sem as exclusões (o mesmo do painel).
create function public.planilha_omie_categorias(p_de date, p_ate date)
returns table (natureza text, categoria text, itens text, contas bigint, pago text, recebido text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'período inválido: % a %', p_de, p_ate;
  end if;
  return query
  with realizado as materialized (
    select c.categoria_id, c.natureza, c.valor
      from public.contas_do_resultado('todas') c
     where c.efetivada and not c.fora and c.data_efetivacao between p_de and p_ate
  ),
  por_categoria as (
    select r.categoria_id, count(*) as v_contas,
           coalesce(sum(r.valor) filter (where r.natureza = 'pagar'), 0) as v_pago,
           coalesce(sum(r.valor) filter (where r.natureza = 'receber'), 0) as v_recebido
      from realizado r
     where r.categoria_id is not null
     group by r.categoria_id
  ),
  itens as (
    select ci.categoria_id, string_agg(ci.item, ' | ' order by ci.item) as v_itens
      from public.categoria_do_item ci
     group by ci.categoria_id
  )
  select x.natureza, x.categoria, x.itens, x.contas, x.pago::text, x.recebido::text
    from (
      select cat.natureza, cat.nome as categoria, coalesce(i.v_itens, '') as itens, coalesce(p.v_contas, 0) as contas,
             coalesce(p.v_pago, 0) as pago, coalesce(p.v_recebido, 0) as recebido, cat.ordem, 0 as fim
        from public.categorias cat
        left join por_categoria p on p.categoria_id = cat.id
        left join itens i on i.categoria_id = cat.id
       where public.slug_da_categoria(cat.nome) not in ('transferencia', 'transicao-de-sistema')
      union all
      select r.natureza, 'Sem categoria', '', count(*),
             coalesce(sum(r.valor) filter (where r.natureza = 'pagar'), 0),
             coalesce(sum(r.valor) filter (where r.natureza = 'receber'), 0), 0, 1
        from realizado r
       where r.categoria_id is null
       group by r.natureza
    ) x
   order by x.natureza, x.fim, x.ordem, x.categoria;
end;
$$;

-- Clientes e fornecedores das contas que vão para o Omie: convênios, fornecedores e prestadores de serviço, pelo nome do
-- ProDoctor. Nunca paciente (ADR-0005): o tipo "Paciente" fica de fora, e o Hub nem guarda o nome. Entra quem teve
-- conta efetivada no período ou tem conta em aberto (que ainda vai para o Omie).
create function public.planilha_omie_cadastros(p_de date, p_ate date)
returns table (tipo text, nome text, unidades text, contas bigint, a_pagar text, a_receber text, em_aberto bigint)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'período inválido: % a %', p_de, p_ate;
  end if;
  return query
  select c.tipo_cliente_fornecedor, btrim(c.cliente_fornecedor),
         string_agg(distinct c.unidade, ', ' order by c.unidade), count(*),
         coalesce(sum(c.valor) filter (where c.natureza = 'pagar'), 0)::text,
         coalesce(sum(c.valor) filter (where c.natureza = 'receber'), 0)::text,
         count(*) filter (where c.aberta)
    from public.contas_do_resultado('todas') c
   where not c.fora
     and c.tipo_cliente_fornecedor is distinct from 'Paciente'
     and nullif(btrim(c.cliente_fornecedor), '') is not null
     and ((c.efetivada and c.data_efetivacao between p_de and p_ate) or c.aberta)
   group by 1, 2
   order by 1, 2;
end;
$$;

-- Médicos do repasse a partir de p_de (mês "AAAA-MM"), que vão virar fornecedores PJ no Omie (issue 27). O total é o dos
-- títulos ativos, em centavos, como na tela de repasses. eh_medico nulo = ainda não revisado em Cadastros.
create function public.planilha_omie_medicos(p_de text)
returns table (nome text, eh_medico boolean, titulos bigint, total_centavos text, ultimo_mes text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_de is null or p_de !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mês inválido: %', coalesce(p_de, 'null');
  end if;
  return query
  select coalesce(max(p.nome), max(t.nome_profissional_origem)), bool_and(p.eh_medico), count(*),
         sum(t.total_centavos)::text, max(t.mes)
    from public.titulos_repasse t
    left join public.profissionais p on p.id = t.profissional_id
   where t.ativo and t.mes >= p_de and p.eh_medico is not false
   group by coalesce('id:' || t.profissional_id, 'nome:' || t.nome_profissional_origem)
   order by sum(t.total_centavos) desc, 1;
end;
$$;

revoke execute on function public.contas_do_resultado(text) from public, anon, authenticated;
grant execute on function public.contas_do_resultado(text) to service_role;
revoke execute on function public.planilha_omie_categorias(date, date) from public, anon, authenticated;
grant execute on function public.planilha_omie_categorias(date, date) to service_role;
revoke execute on function public.planilha_omie_cadastros(date, date) from public, anon, authenticated;
grant execute on function public.planilha_omie_cadastros(date, date) to service_role;
revoke execute on function public.planilha_omie_medicos(text) from public, anon, authenticated;
grant execute on function public.planilha_omie_medicos(text) to service_role;
