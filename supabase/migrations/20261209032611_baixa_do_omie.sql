-- Issue 28: a baixa do Omie vira o realizado do Hub a partir da data de corte de cada app (ADR-0006).
--
-- 1. omie_baixas: a baixa de cada título, lida dos movimentos (financas/mf). A listagem de títulos não traz data nem
--    valor pago. O título pode vir uma vez ou uma vez por baixa: o valor pago é do título inteiro e a data é a da
--    última baixa.
create table public.omie_baixas (
  app text not null references public.omie_apps (codigo) on delete restrict,
  natureza text not null check (natureza in ('pagar', 'receber')),
  codigo_titulo text not null,
  codigo_integracao text,
  status text,
  liquidado boolean not null,
  valor_pago numeric not null check (valor_pago >= 0),
  valor_aberto numeric not null,
  data_baixa date,
  ultimo_job bigint references public.omie_jobs (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (app, natureza, codigo_titulo),
  check (valor_pago = 0 or data_baixa is not null)
);
alter table public.omie_baixas enable row level security;

create function public.gravar_baixas_do_omie(p_app text, p_job_id bigint, p_baixas jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  if jsonb_typeof(p_baixas) is distinct from 'array' then raise exception 'baixas do Omie devem vir numa lista'; end if;
  insert into public.omie_baixas as b (app, natureza, codigo_titulo, codigo_integracao, status, liquidado, valor_pago,
                                       valor_aberto, data_baixa, ultimo_job, atualizado_em)
  select distinct on (x.natureza, x.codigo_titulo)
         p_app, x.natureza, x.codigo_titulo, x.codigo_integracao, x.status, coalesce(x.liquidado, false),
         coalesce(x.valor_pago, 0), coalesce(x.valor_aberto, 0),
         case when coalesce(x.valor_pago, 0) > 0 then x.data_baixa end, p_job_id, now()
    from jsonb_to_recordset(p_baixas) as x(natureza text, codigo_titulo text, codigo_integracao text, status text,
                                            liquidado boolean, valor_pago numeric, valor_aberto numeric, data_baixa date)
   order by x.natureza, x.codigo_titulo, x.data_baixa desc nulls last
  on conflict (app, natureza, codigo_titulo) do update
     set codigo_integracao = excluded.codigo_integracao, status = excluded.status, liquidado = excluded.liquidado,
         valor_pago = excluded.valor_pago, valor_aberto = excluded.valor_aberto,
         -- Uma leitura só do que mudou pode trazer só a baixa nova: fica a data mais recente. Sem nada pago, sem data.
         data_baixa = case when excluded.valor_pago > 0
                           then greatest(case when b.valor_pago > 0 then b.data_baixa end, excluded.data_baixa) end,
         ultimo_job = excluded.ultimo_job, atualizado_em = now();
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- 2. Data de corte por app: sempre dia 1 (a tabela já recusa outro dia), cadastrada pelo admin e auditada. Nula volta
--    tudo para o ProDoctor.
create function public.definir_data_de_corte(p_app text, p_data date, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_antes date;
begin
  if p_data is not null and extract(day from p_data) <> 1 then
    raise exception 'a data de corte é sempre o primeiro dia de um mês';
  end if;
  select a.data_de_corte into v_antes from public.omie_apps a where a.codigo = p_app for update;
  if not found then raise exception 'app do Omie inexistente: %', coalesce(p_app, 'null'); end if;
  if v_antes is not distinct from p_data then return false; end if;

  update public.omie_apps set data_de_corte = p_data where codigo = p_app;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'data_de_corte_do_omie_alterada', 'omie_apps', p_app,
          jsonb_build_object('app', p_app, 'antes', v_antes, 'depois', p_data));
  return true;
end;
$$;

-- 3. A regra única da fonte do realizado: conta enviada (título ativo), com vencimento a partir do corte do app, usa a
--    baixa do Omie. As outras seguem o ProDoctor. Todas as telas leem daqui.
--    O título agrupado (taxa de cartão) espalha o valor pago pelas contas na proporção do valor de cada uma; a maior
--    leva a diferença de centavo, então as partes somam o valor pago.
create function public.baixas_do_omie_das_contas()
returns table (conta_id bigint, empresa text, chave_da_conta text, app text, chave text, codigo_omie text, natureza text,
               valor_da_conta numeric, efetivada_no_prodoctor boolean, data_no_prodoctor date, excluido_no_omie boolean,
               valor_do_titulo numeric, valor_pago_do_titulo numeric, efetivada boolean, data_efetivacao date,
               valor_efetivado numeric)
language sql
stable
set search_path = ''
as $$
  with contas as (
    select e.id as envio_id, e.app, e.chave, e.codigo_omie, e.natureza, c.id as conta_id, c.empresa,
           'PD-' || upper(c.empresa) || '-' || c.codigo_local || '-' || c.numero as chave_da_conta,
           coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) as valor_da_conta,
           c.situacao in ('PAGA', 'RECEBIDA') as pd_efetivada, c.data_efetivacao as pd_data
      from public.omie_envios e
      join public.omie_apps a on a.codigo = e.app and a.data_de_corte is not null
      join public.omie_envio_contas ec on ec.envio_id = e.id
      join public.contas_pagar_receber c on c.id = ec.conta_id
     where e.estado = 'enviado' and c.data_vencimento >= a.data_de_corte
  ),
  titulos as (
    select k.*, sum(k.valor_da_conta) over w as valor_do_titulo, count(*) over w as n,
           row_number() over (partition by k.envio_id order by k.valor_da_conta desc, k.conta_id) as ordem,
           coalesce(b.valor_pago, 0) as valor_pago, b.data_baixa, coalesce(r.excluido, false) as excluido
      from contas k
      left join public.omie_baixas b on b.app = k.app and b.natureza = k.natureza and b.codigo_titulo = k.codigo_omie
      left join public.omie_registros r on r.app = k.app and r.tipo = 'conta_' || k.natureza and r.codigo_omie = k.codigo_omie
    window w as (partition by k.envio_id)
  ),
  partes as (
    select t.*, t.valor_pago > 0 and not t.excluido as paga,
           case when t.valor_do_titulo <> 0 then round(t.valor_pago * t.valor_da_conta / t.valor_do_titulo, 2)
                else round(t.valor_pago / t.n, 2) end as parte
      from titulos t
  )
  select p.conta_id, p.empresa, p.chave_da_conta, p.app, p.chave, p.codigo_omie, p.natureza, p.valor_da_conta,
         p.pd_efetivada, p.pd_data, p.excluido, p.valor_do_titulo, p.valor_pago, p.paga,
         case when p.paga then p.data_baixa end,
         case when not p.paga then 0
              when p.ordem = 1 then p.parte + (p.valor_pago - sum(p.parte) over (partition by p.envio_id))
              else p.parte end
    from partes p;
$$;

-- 4. Título com baixa: também quando os movimentos dizem que algo foi pago (além da situação na listagem de títulos).
create or replace function public.titulo_do_omie_com_baixa(p_app text, p_natureza text, p_codigo text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'conta_' || p_natureza and r.codigo_omie = p_codigo and not r.excluido
                    and upper(btrim(coalesce(r.dados ->> 'status_titulo', '')))
                        not in ('', 'A VENCER', 'ATRASADO', 'VENCE HOJE', 'CANCELADO'))
      or exists (select 1 from public.omie_baixas b
                  where b.app = p_app and b.natureza = p_natureza and b.codigo_titulo = p_codigo and b.valor_pago > 0);
$$;

-- 5. contas_do_resultado (painel: resultado do mês, 12 meses, categorias e cascata): igual à versão de
--    20261201105013_contas_do_resultado_rapido.sql, com a situação, a data e o valor efetivados vindos da regra acima.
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
                when o.efetivada then case public.natureza_da_conta(c.situacao) when 'pagar' then 'PAGA' else 'RECEBIDA' end
                else case public.natureza_da_conta(c.situacao) when 'pagar' then 'PAGAR' else 'RECEBER' end
           end as situacao,
           c.data_vencimento,
           case when o.conta_id is null then c.data_efetivacao else o.data_efetivacao end as data_efetivacao,
           c.grupo_receita_despesa as v_codigo, c.nome_grupo_receita_despesa as v_nome,
           case when o.conta_id is not null and o.efetivada then o.valor_efetivado
                when o.conta_id is null and c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor,
           c.cliente_fornecedor as v_cliente, c.tipo_cliente_fornecedor as v_tipo
      from public.contas_pagar_receber c
      left join omie o on o.conta_id = c.id
     where c.visto_na_ultima_sync
       and c.situacao in ('PAGAR', 'PAGA', 'RECEBER', 'RECEBIDA')
  ),
  base as materialized (
    select public.natureza_da_conta(c.situacao) as v_natureza, c.situacao, c.data_vencimento, c.data_efetivacao,
           public.unidade_do_plano(c.v_codigo) as v_unidade,
           split_part(btrim(c.v_codigo), '.', 1) as v_raiz,
           public.natureza_do_plano(c.v_codigo) as v_natureza_do_plano,
           public.item_sem_unidade(c.v_nome) as v_item,
           c.v_valor, c.v_cliente, c.v_tipo, c.id, c.numero, c.conta, c.forma_efetivacao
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
         m.v_fora, m.v_abaixo, m.v_valor, m.v_cliente, m.v_tipo, m.id, m.numero, m.conta, m.forma_efetivacao, m.v_item, m.v_natureza_do_plano
    from marcada m;
end;
$$;

-- 6. Telas de contas: a mesma regra, e a origem da baixa de cada conta (coluna nova `baixa_pelo_omie`). Muda o tipo de
--    retorno, então as duas são recriadas. As que leem contas_filtradas por nome (totais, resumo, maiores) seguem iguais.
drop function public.listar_contas(text, text, date, date, text, text[], text[], text, date, text, boolean);
drop function public.contas_filtradas(text, text, date, date, text, text[], text[], text, date);

create function public.contas_filtradas(p_natureza text, p_aba text, p_de date, p_ate date, p_tipo_data text,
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
    select c.id, c.codigo_local, c.numero, c.data_inclusao, c.data_vencimento, c.grupo_receita_despesa,
           c.cliente_fornecedor, c.tipo_cliente_fornecedor, c.nome_grupo_receita_despesa,
           coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) as v_valor,
           o.conta_id is not null as v_omie,
           case when o.conta_id is null then c.situacao
                when o.efetivada then case public.natureza_da_conta(c.situacao) when 'pagar' then 'PAGA' else 'RECEBIDA' end
                else case public.natureza_da_conta(c.situacao) when 'pagar' then 'PAGAR' else 'RECEBER' end
           end as v_situacao,
           case when o.conta_id is null then c.data_efetivacao else o.data_efetivacao end as v_data_efetivacao,
           case when o.conta_id is null then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else o.valor_efetivado end as v_efetivado
      from public.contas_pagar_receber c
      left join omie o on o.conta_id = c.id
     where c.visto_na_ultima_sync
       and public.natureza_da_conta(c.situacao) = p_natureza
       and (p_aba = 'todas' or public.unidade_do_plano(c.grupo_receita_despesa) = p_aba)
  ),
  base as (
    select c.id, c.codigo_local, c.numero, c.data_inclusao, c.data_vencimento, c.v_data_efetivacao as data_efetivacao,
           c.v_situacao as situacao, c.grupo_receita_despesa,
           case when nullif(c.cliente_fornecedor, '') is not null then c.cliente_fornecedor
                else nullif(c.tipo_cliente_fornecedor, '') end as v_fornecedor,
           public.item_sem_unidade(c.nome_grupo_receita_despesa) as v_item,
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
  com_categoria as (
    select b.*, cat.id as v_categoria_id, coalesce(cat.nome, 'Sem categoria') as v_categoria,
           case when cat.id is null then 'sem-categoria' else public.slug_da_categoria(cat.nome) end as v_slug, cat.natureza as v_categoria_natureza,
           cat.ordem as v_ordem
      from base b
      left join public.categoria_do_item ci
        on ci.natureza = public.natureza_do_plano(b.grupo_receita_despesa) and ci.item = b.v_item
      left join public.categorias cat on cat.id = ci.categoria_id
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

create function public.listar_contas(p_natureza text, p_aba text, p_de date, p_ate date, p_tipo_data text,
                                     p_situacoes text[], p_categorias text[], p_fornecedor text, p_hoje date default null,
                                     p_ordem text default 'vencimento', p_decrescente boolean default false)
returns table (id bigint, codigo_local text, numero text, data_inclusao date, data_vencimento date, data_efetivacao date,
               situacao text, vencida boolean, fornecedor text, categoria_id bigint, categoria text, categoria_slug text,
               item text, valor text, efetivado text, baixa_pelo_omie boolean)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_ordem is null or p_ordem not in ('entrada', 'vencimento', 'efetivacao', 'numero', 'fornecedor', 'categoria', 'item',
                                         'valor', 'situacao') then
    raise exception 'ordem inválida: %', coalesce(p_ordem, 'null');
  end if;

  return query
  select f.id, f.codigo_local, f.numero, f.data_inclusao, f.data_vencimento, f.data_efetivacao, f.situacao, f.vencida,
         f.fornecedor, f.categoria_id, f.categoria, f.categoria_slug, f.item, f.valor::text, f.efetivado::text, f.baixa_pelo_omie
    from public.contas_filtradas(p_natureza, p_aba, p_de, p_ate, p_tipo_data, p_situacoes, p_categorias, p_fornecedor,
                                 p_hoje) f
   order by
     -- Datas
     case when not p_decrescente then case p_ordem when 'entrada' then f.data_inclusao when 'efetivacao' then f.data_efetivacao
                                                    when 'vencimento' then f.data_vencimento end end asc nulls last,
     case when p_decrescente then case p_ordem when 'entrada' then f.data_inclusao when 'efetivacao' then f.data_efetivacao
                                                when 'vencimento' then f.data_vencimento end end desc nulls last,
     -- Números (nº da conta só quando é número; os outros vão ao fim e desempatam pelo texto)
     case when not p_decrescente then case p_ordem when 'valor' then f.valor
                                                    when 'numero' then case when f.numero ~ '^\d{1,30}$' then f.numero::numeric end
                                      end end asc nulls last,
     case when p_decrescente then case p_ordem when 'valor' then f.valor
                                                when 'numero' then case when f.numero ~ '^\d{1,30}$' then f.numero::numeric end
                                  end end desc nulls last,
     -- Textos
     case when not p_decrescente then case p_ordem when 'numero' then f.numero when 'fornecedor' then lower(f.fornecedor)
                                                    when 'categoria' then lower(f.categoria) when 'item' then lower(f.item)
                                                    when 'situacao' then f.situacao end end asc nulls last,
     case when p_decrescente then case p_ordem when 'numero' then f.numero when 'fornecedor' then lower(f.fornecedor)
                                                when 'categoria' then lower(f.categoria) when 'item' then lower(f.item)
                                                when 'situacao' then f.situacao end end desc nulls last,
     f.data_vencimento nulls last, f.id;
end;
$$;

-- 7. Divergências de baixa entre o ProDoctor e o Omie, uma pendência por conta (ou por título, quando o fato é do
--    título). Fecham sozinhas quando somem. Resolvida à mão, não reabre enquanto a divergência for a mesma
--    (`assinatura`); se mudar, abre de novo.
create function public.divergencias_de_baixa()
returns table (tipo text, empresa text, referencia text, descricao text, detalhes jsonb)
language sql
stable
set search_path = ''
as $$
  with b as materialized (select * from public.baixas_do_omie_das_contas())
  select 'paga_no_prodoctor_aberta_no_omie', b.empresa, b.chave_da_conta, 'Paga no ProDoctor, em aberto no Omie',
         jsonb_build_object('conta_id', b.conta_id, 'chave', b.chave, 'app', b.app, 'natureza', b.natureza,
                            'data_no_prodoctor', b.data_no_prodoctor,
                            'assinatura', coalesce(b.data_no_prodoctor::text, ''))
    from b where b.efetivada_no_prodoctor and not b.efetivada and not b.excluido_no_omie
  union all
  select 'baixada_no_omie_aberta_no_prodoctor', b.empresa, b.chave_da_conta, 'Baixada no Omie, em aberto no ProDoctor',
         jsonb_build_object('conta_id', b.conta_id, 'chave', b.chave, 'app', b.app, 'natureza', b.natureza,
                            'data_baixa', b.data_efetivacao, 'valor', b.valor_efetivado,
                            'assinatura', b.data_efetivacao::text || ':' || b.valor_efetivado::text)
    from b where b.efetivada and not b.efetivada_no_prodoctor
  union all
  select distinct on (b.chave) 'valor_baixado_diferente', b.app, b.chave, 'Valor baixado no Omie diferente do valor da conta',
         jsonb_build_object('chave', b.chave, 'app', b.app, 'natureza', b.natureza, 'valor_pago', b.valor_pago_do_titulo,
                            'valor', b.valor_do_titulo,
                            'assinatura', b.valor_pago_do_titulo::text || '/' || b.valor_do_titulo::text)
    from b where b.efetivada and b.valor_pago_do_titulo <> b.valor_do_titulo
  union all
  select 'titulo_excluido_no_omie', e.app, e.chave, 'Título enviado excluído no Omie',
         jsonb_build_object('chave', e.chave, 'app', e.app, 'natureza', e.natureza, 'codigo_omie', e.codigo_omie,
                            'assinatura', e.codigo_omie)
    from public.omie_envios e
    join public.omie_registros r on r.app = e.app and r.tipo = 'conta_' || e.natureza and r.codigo_omie = e.codigo_omie
   where e.estado = 'enviado' and r.excluido;
$$;

-- 8. conferir_envios_do_omie: igual à versão de 20261208054145_repasse_no_omie.sql, mais as divergências de baixa.
create or replace function public.conferir_envios_do_omie()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_novas integer;
  v_resolvidas integer;
begin
  perform pg_advisory_xact_lock(hashtext('conferir_envios_do_omie'));

  with devidas as materialized (
    select 'titulo_do_omie_mudou_com_baixa' as tipo, t.app as empresa, t.chave as referencia,
           'Título do Omie com baixa mudou no ProDoctor' as descricao,
           jsonb_build_object('chave', t.chave, 'app', t.app, 'natureza', t.natureza, 'codigo_omie', t.codigo_omie,
                              'antes', t.enviado, 'depois', t.origem) as detalhes
      from public.titulos_do_omie() t where t.situacao = 'mudou_com_baixa'
    union all
    select 'repasse_lancado_a_mao', m.empresa, m.chave, 'Repasse lançado à mão no ProDoctor',
           jsonb_build_object('conta_id', m.id, 'chave', m.chave, 'mes', m.mes, 'profissional_id', m.profissional_id,
                              'profissional', m.profissional, 'item', m.item)
      from public.repasses_lancados_a_mao() m where not m.aceita
    union all
    select d.tipo, d.empresa, d.referencia, d.descricao, d.detalhes from public.divergencias_de_baixa() d
  ),
  novas as (
    insert into public.pendencias (tipo, empresa, referencia, descricao, detalhes)
    select d.tipo, d.empresa, d.referencia, d.descricao, d.detalhes
      from devidas d
     where not exists (select 1 from public.pendencias p
                        where p.tipo = d.tipo and p.empresa = d.empresa and p.referencia = d.referencia and p.estado = 'aberta')
       -- Resolvida à mão com a mesma divergência: o usuário já conferiu.
       and not (d.detalhes ? 'assinatura'
                and exists (select 1 from public.pendencias p
                             where p.tipo = d.tipo and p.empresa = d.empresa and p.referencia = d.referencia
                               and p.estado = 'resolvida' and p.justificativa <> 'A baixa não está mais divergente.'
                               and p.detalhes ->> 'assinatura' = d.detalhes ->> 'assinatura'))
    returning 1
  ),
  resolvidas as (
    update public.pendencias p
       set estado = 'resolvida', resolvido_em = now(),
           justificativa = case p.tipo when 'repasse_lancado_a_mao' then 'A conta não é mais um repasse lançado à mão.'
                                       when 'titulo_do_omie_mudou_com_baixa' then 'O título não está mais divergente.'
                                       else 'A baixa não está mais divergente.' end
     where p.tipo in ('titulo_do_omie_mudou_com_baixa', 'repasse_lancado_a_mao', 'paga_no_prodoctor_aberta_no_omie',
                      'baixada_no_omie_aberta_no_prodoctor', 'valor_baixado_diferente', 'titulo_excluido_no_omie')
       and p.estado = 'aberta'
       and not exists (select 1 from devidas d where d.tipo = p.tipo and d.empresa = p.empresa and d.referencia = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 9. Fechado ao navegador (ADR-0002).
revoke execute on function public.gravar_baixas_do_omie(text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.definir_data_de_corte(text, date, uuid) from public, anon, authenticated;
revoke execute on function public.baixas_do_omie_das_contas() from public, anon, authenticated;
revoke execute on function public.divergencias_de_baixa() from public, anon, authenticated;
revoke execute on function public.contas_filtradas(text, text, date, date, text, text[], text[], text, date)
  from public, anon, authenticated;
revoke execute on function public.listar_contas(text, text, date, date, text, text[], text[], text, date, text, boolean)
  from public, anon, authenticated;
grant execute on function public.gravar_baixas_do_omie(text, bigint, jsonb) to service_role;
grant execute on function public.definir_data_de_corte(text, date, uuid) to service_role;
grant execute on function public.baixas_do_omie_das_contas() to service_role;
grant execute on function public.divergencias_de_baixa() to service_role;
grant execute on function public.contas_filtradas(text, text, date, date, text, text[], text[], text, date) to service_role;
grant execute on function public.listar_contas(text, text, date, date, text, text[], text[], text, date, text, boolean)
  to service_role;
