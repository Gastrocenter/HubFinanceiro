-- Issue 48: a confirmação "Enviar ao Omie" ficava em "Lendo a fila…" porque o banco não dava conta. Cada leitura do painel,
-- do DRE e da fila recalculava, em todas as contas, a unidade, a natureza e o item a partir do texto do plano (funções
-- SQL com search_path fixo, que o planejador não expande), e a fila do Omie faz isso três vezes.
-- Agora a conta guarda esses quatro valores, calculados pelo próprio banco ao gravar. As regras e os resultados são os
-- mesmos: as funções continuam sendo o único lugar da regra.
--
-- ATENÇÃO: mudar natureza_da_conta, unidade_do_plano, natureza_do_plano ou item_sem_unidade não recalcula o que já está
-- gravado. Quem mudar uma delas recria a coluna correspondente na mesma migration.

-- 1. Os valores gravados. Reescreve a tabela uma vez (segundos, com ela travada).
alter table public.contas_pagar_receber
  add column natureza_da_conta text generated always as (public.natureza_da_conta(situacao)) stored,
  add column unidade_do_plano text generated always as (public.unidade_do_plano(grupo_receita_despesa)) stored,
  add column natureza_do_plano text generated always as (public.natureza_do_plano(grupo_receita_despesa)) stored,
  add column item_do_plano text generated always as (public.item_sem_unidade(nome_grupo_receita_despesa)) stored;

-- 2. contas_do_resultado: igual à versão de 20261209032611_baixa_do_omie.sql, lendo as colunas.
create or replace function public.contas_do_resultado(p_aba text)
returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date, unidade text,
               categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean, abaixo_da_linha boolean,
               valor numeric, cliente_fornecedor text, tipo_cliente_fornecedor text, id bigint, numero text, conta text,
               forma_efetivacao text, item text, natureza_do_plano text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with omie as materialized (
    select o.conta_id, o.efetivada, o.data_efetivacao, o.valor_efetivado from public.baixas_do_omie_das_contas() o
  ),
  contas as materialized (
    select c.id, c.numero, c.conta, c.forma_efetivacao,
           case when o.conta_id is null then c.situacao
                when o.efetivada then case c.natureza_da_conta when 'pagar' then 'PAGA' else 'RECEBIDA' end
                else case c.natureza_da_conta when 'pagar' then 'PAGAR' else 'RECEBER' end
           end as situacao,
           c.data_vencimento,
           case when o.conta_id is null then c.data_efetivacao else o.data_efetivacao end as data_efetivacao,
           c.grupo_receita_despesa as v_codigo, c.natureza_da_conta as v_natureza, c.unidade_do_plano as v_unidade,
           c.natureza_do_plano as v_natureza_do_plano, c.item_do_plano as v_item,
           case when o.conta_id is not null and o.efetivada then o.valor_efetivado
                when o.conta_id is null and c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor,
           c.cliente_fornecedor as v_cliente, c.tipo_cliente_fornecedor as v_tipo
      from public.contas_pagar_receber c
      left join omie o on o.conta_id = c.id
     where c.visto_na_ultima_sync
       and c.situacao in ('PAGAR', 'PAGA', 'RECEBER', 'RECEBIDA')
       and (p_aba = 'todas' or c.unidade_do_plano = p_aba)
  ),
  base as materialized (
    select c.v_natureza, c.situacao, c.data_vencimento, c.data_efetivacao,
           c.v_unidade,
           split_part(btrim(c.v_codigo), '.', 1) as v_raiz,
           c.v_natureza_do_plano, c.v_item,
           c.v_valor, c.v_cliente, c.v_tipo, c.id, c.numero, c.conta, c.forma_efetivacao
      from contas c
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
         m.v_fora, m.v_abaixo, m.v_valor, m.v_cliente, m.v_tipo, m.id, m.numero, m.conta, m.forma_efetivacao, m.v_item, m.v_natureza_do_plano
    from marcada m;
end;
$$;

-- 3. contas_filtradas (telas de contas): idem, com o slug calculado uma vez por categoria.
create or replace function public.contas_filtradas(p_natureza text, p_aba text, p_de date, p_ate date, p_tipo_data text,
                                        p_situacoes text[], p_categorias text[], p_fornecedor text, p_hoje date default null)
returns table (id bigint, codigo_local text, numero text, data_inclusao date, data_vencimento date, data_efetivacao date,
               situacao text, fornecedor text, item text, categoria_id bigint, categoria text, categoria_slug text,
               categoria_natureza text, categoria_ordem integer, valor numeric, efetivado numeric, aberta boolean,
               efetivada boolean, vencida boolean, baixa_pelo_omie boolean)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_trecho text := nullif(btrim(coalesce(p_fornecedor, '')), '');
begin
  if p_natureza is null or p_natureza not in ('pagar', 'receber') then
    raise exception 'natureza inválida: %', coalesce(p_natureza, 'null');
  end if;
  if p_aba is null or p_aba not in ('stella', 'sabin', 'todas') then
    raise exception 'aba inválida: %', coalesce(p_aba, 'null');
  end if;
  if p_tipo_data is null or p_tipo_data not in ('vencimento', 'entrada', 'efetivacao') then
    raise exception 'tipo de data inválido: %', coalesce(p_tipo_data, 'null');
  end if;
  if p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'período inválido: % a %', coalesce(p_de::text, 'null'), coalesce(p_ate::text, 'null');
  end if;
  if exists (select 1 from unnest(coalesce(p_situacoes, '{}')) s where s is null or s not in ('aberta', 'efetivada', 'vencida')) then
    raise exception 'situação inválida em %', p_situacoes;
  end if;

  return query
  with omie as materialized (
    select o.conta_id, o.efetivada, o.data_efetivacao, o.valor_efetivado from public.baixas_do_omie_das_contas() o
  ),
  contas as (
    select c.id, c.codigo_local, c.numero, c.data_inclusao, c.data_vencimento, c.natureza_do_plano,
           c.cliente_fornecedor, c.tipo_cliente_fornecedor, c.item_do_plano,
           coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) as v_valor,
           o.conta_id is not null as v_omie,
           case when o.conta_id is null then c.situacao
                when o.efetivada then case c.natureza_da_conta when 'pagar' then 'PAGA' else 'RECEBIDA' end
                else case c.natureza_da_conta when 'pagar' then 'PAGAR' else 'RECEBER' end
           end as v_situacao,
           case when o.conta_id is null then c.data_efetivacao else o.data_efetivacao end as v_data_efetivacao,
           case when o.conta_id is null then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else o.valor_efetivado end as v_efetivado
      from public.contas_pagar_receber c
      left join omie o on o.conta_id = c.id
     where c.visto_na_ultima_sync
       and c.natureza_da_conta = p_natureza
       and (p_aba = 'todas' or c.unidade_do_plano = p_aba)
  ),
  base as (
    select c.id, c.codigo_local, c.numero, c.data_inclusao, c.data_vencimento, c.v_data_efetivacao as data_efetivacao,
           c.v_situacao as situacao, c.natureza_do_plano,
           case when nullif(c.cliente_fornecedor, '') is not null then c.cliente_fornecedor
                else nullif(c.tipo_cliente_fornecedor, '') end as v_fornecedor,
           c.item_do_plano as v_item,
           c.v_valor, c.v_efetivado,
           c.v_situacao in ('PAGAR', 'RECEBER') as v_aberta,
           c.v_situacao in ('PAGA', 'RECEBIDA') as v_efetivada,
           c.v_situacao in ('PAGAR', 'RECEBER') and c.data_vencimento < v_hoje as v_vencida,
           c.v_omie
      from contas c
     where case p_tipo_data when 'vencimento' then c.data_vencimento
                            when 'entrada' then c.data_inclusao
                            else c.v_data_efetivacao end between p_de and p_ate
  ),
  ligacoes as materialized (
    select ci.natureza, ci.item, cat.id, cat.nome, public.slug_da_categoria(cat.nome) as slug, cat.natureza as categoria_natureza,
           cat.ordem
      from public.categoria_do_item ci
      join public.categorias cat on cat.id = ci.categoria_id
  ),
  com_categoria as (
    select b.*, cat.id as v_categoria_id, coalesce(cat.nome, 'Sem categoria') as v_categoria,
           coalesce(cat.slug, 'sem-categoria') as v_slug, cat.categoria_natureza as v_categoria_natureza,
           cat.ordem as v_ordem
      from base b
      left join ligacoes cat on cat.natureza = b.natureza_do_plano and cat.item = b.v_item
  )
  select x.id, x.codigo_local, x.numero, x.data_inclusao, x.data_vencimento, x.data_efetivacao, x.situacao, x.v_fornecedor,
         x.v_item, x.v_categoria_id, x.v_categoria, x.v_slug, x.v_categoria_natureza, x.v_ordem, x.v_valor, x.v_efetivado,
         x.v_aberta, x.v_efetivada, x.v_vencida, x.v_omie
    from com_categoria x
   where (coalesce(cardinality(p_situacoes), 0) = 0
          or (x.v_aberta and not x.v_vencida and 'aberta' = any (p_situacoes))
          or (x.v_efetivada and 'efetivada' = any (p_situacoes))
          or (x.v_vencida and 'vencida' = any (p_situacoes)))
     and (coalesce(cardinality(p_categorias), 0) = 0 or x.v_slug = any (p_categorias))
     and (v_trecho is null
          or x.v_fornecedor ilike '%' || replace(replace(replace(v_trecho, '\', '\\'), '%', '\%'), '_', '\_') || '%');
end;
$$;

-- 4. repasses_lancados_a_mao: mesma regra de 20261208054145_repasse_no_omie.sql.
create or replace function public.repasses_lancados_a_mao()
returns table (id bigint, chave text, empresa text, mes text, profissional_id bigint, profissional text, item text,
               aceita boolean)
language sql
stable
set search_path = ''
as $$
  with do_resultado as materialized (
    select r.id, r.data_vencimento, r.item, r.cliente_fornecedor
      from public.contas_do_resultado('todas') r
     where not r.fora and r.natureza_do_plano = 'pagar'
  ),
  -- O nome comparável é caro: sai uma vez por item, por conta de repasse e por profissional, e não por linha da junção.
  itens as materialized (
    select d.item from (select distinct x.item from do_resultado x) d where public.nome_comparavel(d.item) like '%repasse%'
  ),
  contas as materialized (
    select r.id, c.empresa, 'PD-' || upper(c.empresa) || '-' || c.codigo_local || '-' || c.numero as chave,
           to_char(r.data_vencimento, 'YYYY-MM') as mes, r.item, public.nome_comparavel(r.cliente_fornecedor) as nome
      from do_resultado r
      join itens i on i.item = r.item
      join public.contas_pagar_receber c on c.id = r.id
  ),
  profissionais as materialized (
    select d.profissional_id, d.nome_profissional_origem, coalesce(p.nome, d.nome_profissional_origem) as profissional,
           array[public.nome_comparavel(d.nome_profissional_origem), public.nome_comparavel(p.nome),
                 public.nome_comparavel(p.razao_social)] as nomes
      from (select distinct t.profissional_id, t.nome_profissional_origem from public.titulos_repasse t where t.ativo) d
      left join public.profissionais p on p.id = d.profissional_id
  ),
  casadas as (
    select distinct on (k.id) k.id, k.chave, k.empresa, k.mes, t.profissional_id, p.profissional, k.item
      from contas k
      join public.titulos_repasse t on t.ativo and t.mes = k.mes
      join profissionais p on p.profissional_id is not distinct from t.profissional_id
                          and p.nome_profissional_origem = t.nome_profissional_origem and k.nome = any (p.nomes)
     where k.nome <> ''
     order by k.id, t.id
  )
  select c.id, c.chave, c.empresa, c.mes, c.profissional_id, c.profissional, c.item,
         exists (select 1 from public.pendencias x
                  where x.tipo = 'repasse_lancado_a_mao' and x.referencia = c.chave and x.estado = 'resolvida'
                    and x.justificativa is distinct from 'A conta não é mais um repasse lançado à mão.')
    from casadas c;
$$;
