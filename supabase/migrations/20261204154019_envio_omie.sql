-- Issue 26: fila "A enviar ao Omie" e envio pelo usuário (ADR-0006). Nada vai sozinho: o usuário escolhe e envia.
--
-- Um título do Omie nasce de uma conta do ProDoctor (chave PD-<empresa>-<codigo_local>-<numero>) ou, para a taxa de
-- cartão, do dia e da unidade (chave HUB-TX-<P|R>-<UNIDADE>-<aaaammdd>). A chave vai como
-- codigo_lancamento_integracao, então reenviar faz Upsert do mesmo título e nunca duplica.

-- 1. Chave liga/desliga do envio por app (ADR-0003). Nasce desligada: a fila aparece, o botão não.
alter table public.omie_apps add column envio_ligado boolean not null default false;

create function public.definir_envio_ligado(p_app text, p_ligado boolean, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_antes boolean;
begin
  if p_ligado is null then raise exception 'diga se o envio fica ligado ou desligado'; end if;
  select a.envio_ligado into v_antes from public.omie_apps a where a.codigo = p_app for update;
  if not found then raise exception 'app do Omie inexistente: %', coalesce(p_app, 'null'); end if;
  if v_antes = p_ligado then return false; end if;

  update public.omie_apps set envio_ligado = p_ligado where codigo = p_app;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, case when p_ligado then 'envio_ao_omie_ligado' else 'envio_ao_omie_desligado' end, 'omie_apps', p_app,
          jsonb_build_object('app', p_app, 'antes', v_antes, 'depois', p_ligado));
  return true;
end;
$$;

-- 2. Conta corrente padrão de cada unidade. O Omie recusa a conta a pagar sem conta corrente (a não ser que o
--    fornecedor tenha uma padrão); o financeiro troca a conta na baixa, se precisar.
create function public.conta_corrente_omie_valida(p_app text, p_codigo text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'conta_corrente' and r.codigo_omie = p_codigo and not r.excluido
                    and coalesce(r.dados ->> 'inativo', 'N') <> 'S' and coalesce(r.dados ->> 'bloqueado', 'N') <> 'S');
$$;

create table public.conta_corrente_omie_da_unidade (
  unidade text primary key check (unidade in ('stella', 'sabin')),
  codigo_omie text not null check (codigo_omie <> ''),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create function public.definir_conta_corrente_da_unidade(p_unidade text, p_codigo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_app text := public.app_da_unidade(p_unidade);
  v_antes text;
begin
  if p_unidade is null or p_unidade not in ('stella', 'sabin') then
    raise exception 'unidade inválida: %', coalesce(p_unidade, 'null');
  end if;
  if v_app is null then
    raise exception 'a unidade % não tem app do Omie', p_unidade;
  end if;
  if p_codigo is not null and not public.conta_corrente_omie_valida(v_app, p_codigo) then
    raise exception 'a conta corrente % não existe ativa no app %', p_codigo, v_app;
  end if;

  select d.codigo_omie into v_antes from public.conta_corrente_omie_da_unidade d where d.unidade = p_unidade for update;
  if v_antes is not distinct from p_codigo then return false; end if;

  if p_codigo is null then
    delete from public.conta_corrente_omie_da_unidade where unidade = p_unidade;
  else
    insert into public.conta_corrente_omie_da_unidade (unidade, codigo_omie) values (p_unidade, p_codigo)
    on conflict (unidade) do update set codigo_omie = excluded.codigo_omie, atualizado_em = now();
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'conta_corrente_do_omie_alterada', 'conta_corrente_omie_da_unidade', p_unidade,
          jsonb_build_object('unidade', p_unidade, 'app', v_app, 'antes', v_antes, 'depois', p_codigo));
  return true;
end;
$$;

-- 3. A prontidão ganha a falta 'conta_corrente'. Igual à versão de 20261204131101_omie_de_para.sql, mais essa falta.
create or replace function public.prontidao_omie()
returns table (id bigint, unidade text, app text, natureza_do_plano text, item text, fora boolean, faltas text[])
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with contas as materialized (
    select c.id as v_id, c.unidade as v_unidade, a.codigo as v_app,
           c.natureza_do_plano as v_natureza, c.item as v_item, c.fora as v_fora,
           c.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome
      from public.contas_do_resultado('todas') c
      -- O mesmo que app_da_unidade, numa junção só.
      left join lateral (select x.codigo from public.omie_apps x where c.unidade = any (x.unidades)
                          order by x.codigo limit 1) a on true
  ),
  categoria_ok as materialized (
    select l.natureza as v_natureza, l.item as v_item, k.app as v_app
      from public.categoria_omie_do_item l
      join public.categorias_omie_lancaveis k on k.codigo = l.codigo_omie and k.natureza = l.natureza
  ),
  departamento_ok as materialized (
    select d.unidade as v_unidade
      from public.departamento_omie_da_unidade d
     where public.departamento_omie_valido(public.app_da_unidade(d.unidade), d.codigo_omie)
  ),
  conta_corrente_ok as materialized (
    select d.unidade as v_unidade
      from public.conta_corrente_omie_da_unidade d
     where public.conta_corrente_omie_valida(public.app_da_unidade(d.unidade), d.codigo_omie)
  )
  select c.v_id, c.v_unidade, c.v_app, c.v_natureza, c.v_item, c.v_fora,
         case when c.v_fora then '{}'::text[] else array_remove(array[
           case when c.v_app is null then 'unidade' end,
           case when c.v_app is not null and not exists (select 1 from categoria_ok k
                                                          where k.v_natureza = c.v_natureza and k.v_item = c.v_item
                                                            and k.v_app = c.v_app) then 'categoria' end,
           case when c.v_app is not null and not exists (select 1 from departamento_ok d where d.v_unidade = c.v_unidade)
                then 'departamento' end,
           case when c.v_app is not null and not exists (select 1 from conta_corrente_ok d where d.v_unidade = c.v_unidade)
                then 'conta_corrente' end,
           case when c.v_tipo is distinct from 'Paciente' and c.v_nome is null then 'cliente' end
         ], null) end
    from contas c;
end;
$$;

-- 4. Os títulos enviados. `origem` é o que o ProDoctor dizia no último envio com sucesso: se mudar, o título volta
--    para a fila com o antes e o depois. `payload` é o que foi ao Omie. Estados:
--      pendente  = nunca chegou ao Omie (o último envio deu erro);
--      enviado   = existe no Omie com esta chave;
--      cancelado = o usuário cancelou (a pagar é excluída no Omie, a receber é cancelada) e não volta para a fila.
create table public.omie_envios (
  id bigint generated always as identity primary key,
  chave text not null unique check (chave ~ '^(PD|HUB)-[A-Z0-9_-]+$' and length(chave) <= 60),
  app text not null references public.omie_apps (codigo) on delete restrict,
  natureza text not null check (natureza in ('pagar', 'receber')),
  tipo text not null check (tipo in ('conta', 'taxa_de_cartao')),
  estado text not null check (estado in ('pendente', 'enviado', 'cancelado')),
  codigo_omie text,
  origem jsonb not null,
  payload jsonb,
  ultimo_erro text,
  enviado_em timestamptz,
  enviado_por uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (estado = 'pendente' or codigo_omie is not null)
);

-- Quais contas compõem cada título (uma, ou as taxas de cartão do dia).
create table public.omie_envio_contas (
  envio_id bigint not null references public.omie_envios (id) on delete cascade,
  conta_id bigint not null references public.contas_pagar_receber (id) on delete restrict,
  primary key (envio_id, conta_id)
);
create index omie_envio_contas_conta_id_idx on public.omie_envio_contas (conta_id);

-- O título já tem baixa no Omie (lida pela issue 24): aí o Hub não reenvia nem cancela, vira pendência. Situação
-- desconhecida conta como baixa, para nunca sobrescrever um título pago.
create function public.titulo_do_omie_com_baixa(p_app text, p_natureza text, p_codigo text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'conta_' || p_natureza and r.codigo_omie = p_codigo and not r.excluido
                    and upper(btrim(coalesce(r.dados ->> 'status_titulo', '')))
                        not in ('', 'A VENCER', 'ATRASADO', 'VENCE HOJE', 'CANCELADO'));
$$;

-- 5. Todos os títulos que o Hub conhece: os que as contas de hoje formam e os já enviados cujas contas sumiram.
--    Uma regra só para a fila, para as pendências e para os testes.
--
--    Entram as contas que vão ao Omie (não `fora`) e que estão em aberto, vencem a partir da data de corte do app ou
--    já estão num título enviado. Sem data de corte, só as em aberto.
--
--    situacao: nova | erro | mudou | mudou_com_baixa | enviado | cancelado.
--    bloqueios: as faltas da prontidão (a taxa de cartão não precisa de nome), 'cliente_excluido' (o cadastro ligado
--    sumiu do Omie), 'valor' (zero ou negativo), 'ja_enviada' (uma das contas está noutro título enviado) e
--    'saiu_do_prodoctor' (o título enviado não tem mais conta: só dá para cancelar).
create function public.titulos_do_omie()
returns table (chave text, app text, unidade text, natureza text, tipo text, contas bigint[], numeros text[],
               vencimento date, valor numeric, natureza_do_plano text, item text, categoria text,
               codigo_categoria text, codigo_departamento text, id_conta_corrente text,
               cliente_nome text, cliente_codigo_omie text, cliente_integracao text, cliente_a_criar boolean,
               bloqueios text[], situacao text, origem jsonb, enviado jsonb, codigo_omie text, erro text,
               envio_ligado boolean)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with ativas as materialized (
    select ec.conta_id as v_conta, e.chave as v_chave
      from public.omie_envio_contas ec
      join public.omie_envios e on e.id = ec.envio_id and e.estado = 'enviado'
  ),
  prontidao as materialized (
    select p.id as v_id, p.app as v_app, p.faltas as v_faltas from public.prontidao_omie() p
  ),
  contas as materialized (
    select r.id as v_id, r.unidade as v_unidade, r.natureza as v_natureza, r.natureza_do_plano as v_ndp, r.item as v_item,
           r.categoria as v_categoria, r.data_vencimento as v_venc,
           (r.categoria_slug = 'taxa-de-cartao' and r.unidade is not null) as v_taxa,
           r.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome,
           c.empresa as v_empresa, c.codigo_local as v_local, c.numero as v_numero,
           coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) as v_valor,
           p.v_app, p.v_faltas
      from public.contas_do_resultado('todas') r
      join public.contas_pagar_receber c on c.id = r.id
      join prontidao p on p.v_id = r.id
      left join public.omie_apps a on a.codigo = p.v_app
     where not r.fora
       and (r.aberta
            or (a.data_de_corte is not null and r.data_vencimento >= a.data_de_corte)
            or exists (select 1 from ativas x where x.v_conta = r.id))
  ),
  com_chave as materialized (
    select k.*,
           case when k.v_taxa
                then 'HUB-TX-' || case k.v_natureza when 'pagar' then 'P' else 'R' end || '-' || upper(k.v_unidade) || '-'
                     || to_char(k.v_venc, 'YYYYMMDD')
                else 'PD-' || upper(k.v_empresa) || '-' || k.v_local || '-' || k.v_numero end as v_chave
      from contas k
  ),
  faltas as materialized (
    select k.v_chave, array_agg(distinct f order by f) as v_faltas
      from com_chave k cross join lateral unnest(k.v_faltas) f
     where not (k.v_taxa and f = 'cliente')
     group by k.v_chave
  ),
  ja_enviadas as materialized (
    select distinct k.v_chave from com_chave k join ativas x on x.v_conta = k.v_id and x.v_chave <> k.v_chave
  ),
  titulos as materialized (
    select k.v_chave, min(k.v_app) as v_app, min(k.v_unidade) as v_unidade, min(k.v_natureza) as v_natureza,
           bool_or(k.v_taxa) as v_taxa, array_agg(k.v_id order by k.v_id) as v_contas,
           array_agg(k.v_numero order by k.v_id) as v_numeros, min(k.v_venc) as v_venc,
           round(sum(k.v_valor), 2) as v_valor, min(k.v_ndp) as v_ndp, min(k.v_item) as v_item,
           min(k.v_categoria) as v_categoria, min(k.v_tipo) as v_tipo, min(k.v_nome) as v_nome
      from com_chave k
     group by k.v_chave
  ),
  com_cliente as materialized (
    select t.*,
           case when t.v_taxa then 'Operadora de cartão'
                when t.v_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio') then t.v_nome
                else 'Paciente particular' end as v_cliente_nome,
           case when t.v_taxa then 'HUB-OPERADORA-CARTAO'
                when t.v_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')
                  then 'HUB-' || upper(left(md5(t.v_tipo || '|' || t.v_nome), 24))
                else 'HUB-PACIENTE-PARTICULAR' end as v_integracao,
           case when not t.v_taxa and t.v_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')
                then (select l.codigo_omie from public.cadastro_omie_ligado l
                       where l.app = t.v_app and l.tipo = t.v_tipo and l.nome = t.v_nome) end as v_ligado,
           jsonb_build_object(
             'vencimento', t.v_venc, 'valor', t.v_valor::text, 'contas', to_jsonb(t.v_contas), 'unidade', t.v_unidade,
             'item', t.v_ndp || ':' || t.v_item,
             'cliente', case when t.v_taxa then 'Operadora de cartão'
                             else coalesce(t.v_tipo, '') || '|' || coalesce(t.v_nome, '') end) as v_origem
      from titulos t
  ),
  atuais as (
    select c.v_chave, c.v_app, c.v_unidade, c.v_natureza, case when c.v_taxa then 'taxa_de_cartao' else 'conta' end as v_tipo,
           c.v_contas, c.v_numeros, c.v_venc, c.v_valor, c.v_ndp, c.v_item, c.v_categoria,
           (select l.codigo_omie from public.categoria_omie_do_item l where l.natureza = c.v_ndp and l.item = c.v_item) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = c.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d where d.unidade = c.v_unidade) as v_cc,
           c.v_cliente_nome, c.v_ligado, c.v_integracao,
           c.v_ligado is null and not exists (select 1 from public.omie_registros r
                                               where r.app = c.v_app and r.tipo = 'cliente' and not r.excluido
                                                 and r.codigo_integracao = c.v_integracao) as v_a_criar,
           array_remove(coalesce(f.v_faltas, '{}') || array[
             case when c.v_ligado is not null and not exists (select 1 from public.omie_registros r
                                                               where r.app = c.v_app and r.tipo = 'cliente'
                                                                 and r.codigo_omie = c.v_ligado and not r.excluido)
                  then 'cliente_excluido' end,
             case when c.v_valor <= 0 then 'valor' end,
             case when j.v_chave is not null then 'ja_enviada' end], null) as v_bloqueios,
           c.v_origem
      from com_cliente c
      left join faltas f on f.v_chave = c.v_chave
      left join ja_enviadas j on j.v_chave = c.v_chave
  ),
  juntos as (
    select coalesce(t.v_chave, e.chave) as v_chave, coalesce(t.v_app, e.app) as v_app, t.v_unidade,
           coalesce(t.v_natureza, e.natureza) as v_natureza, coalesce(t.v_tipo, e.tipo) as v_tipo,
           coalesce(t.v_contas, (select array_agg(ec.conta_id order by ec.conta_id) from public.omie_envio_contas ec
                                  where ec.envio_id = e.id)) as v_contas,
           t.v_numeros, coalesce(t.v_venc, (e.origem ->> 'vencimento')::date) as v_venc,
           coalesce(t.v_valor, (e.origem ->> 'valor')::numeric) as v_valor, t.v_ndp, t.v_item, t.v_categoria,
           t.v_cat, t.v_dep, t.v_cc, t.v_cliente_nome, t.v_ligado, t.v_integracao, t.v_a_criar,
           case when t.v_chave is null then array['saiu_do_prodoctor'] else t.v_bloqueios end as v_bloqueios,
           t.v_origem, e.estado as v_estado, e.origem as v_enviado, e.codigo_omie as v_codigo, e.ultimo_erro as v_erro
      from atuais t
      full join public.omie_envios e on e.chave = t.v_chave
     where t.v_chave is not null or e.estado = 'enviado'
  )
  select j.v_chave, j.v_app, j.v_unidade, j.v_natureza, j.v_tipo, j.v_contas, j.v_numeros, j.v_venc, j.v_valor,
         j.v_ndp, j.v_item, j.v_categoria, j.v_cat, j.v_dep, j.v_cc, j.v_cliente_nome, j.v_ligado, j.v_integracao,
         coalesce(j.v_a_criar, false), j.v_bloqueios,
         case when j.v_estado is null then 'nova'
              when j.v_estado = 'pendente' then 'erro'
              when j.v_estado = 'cancelado' then 'cancelado'
              when coalesce(j.v_origem, 'null'::jsonb) = j.v_enviado then 'enviado'
              when public.titulo_do_omie_com_baixa(j.v_app, j.v_natureza, j.v_codigo) then 'mudou_com_baixa'
              else 'mudou' end,
         j.v_origem, j.v_enviado, j.v_codigo, j.v_erro,
         coalesce((select a.envio_ligado from public.omie_apps a where a.codigo = j.v_app), false)
    from juntos j;
end;
$$;

-- A fila "A enviar ao Omie": o que ainda pede ação do usuário. Com p_chaves, só esses títulos (o envio relê a fila
-- no servidor; o que a tela mandou é só a escolha).
create function public.fila_do_omie(p_chaves text[] default null)
returns table (chave text, app text, unidade text, natureza text, tipo text, contas bigint[], numeros text[],
               vencimento date, valor numeric, natureza_do_plano text, item text, categoria text,
               codigo_categoria text, codigo_departamento text, id_conta_corrente text,
               cliente_nome text, cliente_codigo_omie text, cliente_integracao text, cliente_a_criar boolean,
               bloqueios text[], situacao text, origem jsonb, enviado jsonb, codigo_omie text, erro text,
               envio_ligado boolean)
language sql
stable
set search_path = ''
as $$
  select t.* from public.titulos_do_omie() t
   where t.situacao in ('nova', 'erro', 'mudou')
     and (p_chaves is null or t.chave = any (p_chaves))
   order by t.vencimento, t.chave;
$$;

-- Os títulos que contêm estas contas (a tela de contas escolhe contas; a taxa de cartão vai com o dia inteiro).
create function public.chaves_do_omie_das_contas(p_ids bigint[])
returns table (chave text)
language sql
stable
set search_path = ''
as $$
  select distinct t.chave from public.fila_do_omie() t where t.contas && p_ids;
$$;

-- 6. O resultado de cada envio. Sucesso: o título passa a 'enviado', com a origem e as contas de agora. Erro: fica
--    visível na conta, que continua na fila; um título já enviado continua enviado (o Omie guarda o anterior).
create function public.registrar_envio_omie(p_chave text, p_app text, p_natureza text, p_tipo text, p_contas bigint[],
                                            p_origem jsonb, p_payload jsonb, p_codigo_omie text, p_erro text,
                                            p_resposta jsonb, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.omie_envios;
  v_id bigint;
begin
  if p_chave is null or p_chave !~ '^(PD|HUB)-[A-Z0-9_-]+$' or length(p_chave) > 60 then
    raise exception 'chave de envio inválida: %', coalesce(p_chave, 'null');
  end if;
  if p_contas is null or cardinality(p_contas) = 0 then raise exception 'título sem conta: %', p_chave; end if;
  if p_origem is null then raise exception 'título sem origem: %', p_chave; end if;
  if p_erro is null and nullif(btrim(coalesce(p_codigo_omie, '')), '') is null then
    raise exception 'envio sem erro precisa do código do Omie: %', p_chave;
  end if;

  select * into v from public.omie_envios e where e.chave = p_chave for update;
  if found and (v.app <> p_app or v.natureza <> p_natureza) then
    raise exception 'o título % já foi enviado a outro app ou natureza', p_chave;
  end if;
  if found and v.estado = 'cancelado' then
    raise exception 'o título % foi cancelado no Omie e não volta a ser enviado', p_chave;
  end if;

  if p_erro is not null then
    if found then
      update public.omie_envios set ultimo_erro = left(p_erro, 2000), atualizado_em = now() where id = v.id;
    else
      insert into public.omie_envios (chave, app, natureza, tipo, estado, origem, ultimo_erro)
      values (p_chave, p_app, p_natureza, p_tipo, 'pendente', p_origem, left(p_erro, 2000))
      returning id into v_id;
      insert into public.omie_envio_contas (envio_id, conta_id) select v_id, unnest(p_contas);
    end if;
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_usuario, 'erro_no_envio_ao_omie', 'omie_envios', p_chave,
            jsonb_build_object('chave', p_chave, 'app', p_app, 'natureza', p_natureza, 'erro', left(p_erro, 2000),
                               'payload', p_payload, 'resposta', p_resposta));
    return;
  end if;

  if found then
    update public.omie_envios
       set tipo = p_tipo, estado = 'enviado', codigo_omie = p_codigo_omie, origem = p_origem, payload = p_payload,
           ultimo_erro = null, enviado_em = now(), enviado_por = p_usuario, atualizado_em = now()
     where id = v.id;
    v_id := v.id;
    delete from public.omie_envio_contas where envio_id = v_id;
  else
    insert into public.omie_envios (chave, app, natureza, tipo, estado, codigo_omie, origem, payload, enviado_em, enviado_por)
    values (p_chave, p_app, p_natureza, p_tipo, 'enviado', p_codigo_omie, p_origem, p_payload, now(), p_usuario)
    returning id into v_id;
  end if;
  insert into public.omie_envio_contas (envio_id, conta_id) select v_id, unnest(p_contas);

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'titulo_enviado_ao_omie', 'omie_envios', p_chave,
          jsonb_build_object('chave', p_chave, 'app', p_app, 'natureza', p_natureza, 'codigo_omie', p_codigo_omie,
                             'reenvio', coalesce(v.estado = 'enviado', false), 'antes', v.origem, 'depois', p_origem,
                             'contas', to_jsonb(p_contas), 'payload', p_payload, 'resposta', p_resposta));
end;
$$;

create function public.registrar_cancelamento_omie(p_chave text, p_resposta jsonb, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.omie_envios;
begin
  select * into v from public.omie_envios e where e.chave = p_chave for update;
  if not found or v.estado <> 'enviado' then
    raise exception 'o título % não está enviado ao Omie', coalesce(p_chave, 'null');
  end if;
  update public.omie_envios set estado = 'cancelado', ultimo_erro = null, atualizado_em = now() where id = v.id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'titulo_cancelado_no_omie', 'omie_envios', p_chave,
          jsonb_build_object('chave', p_chave, 'app', v.app, 'natureza', v.natureza, 'codigo_omie', v.codigo_omie,
                             'origem', v.origem, 'resposta', p_resposta));
end;
$$;

-- O cadastro criado no Omie pelo envio (UpsertCliente). A varredura e o webhook trazem o registro depois.
create function public.registrar_cadastro_criado_no_omie(p_app text, p_integracao text, p_codigo_omie text, p_nome text,
                                                         p_usuario uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'cadastro_criado_no_omie', 'omie_registros', p_app || ':' || p_integracao,
          jsonb_build_object('app', p_app, 'codigo_cliente_integracao', p_integracao, 'codigo_omie', p_codigo_omie,
                             'nome', p_nome));
$$;

-- 7. A conta na tela de contas: pronta, o que falta, e se já está num título do Omie.
drop function public.prontidao_omie_das_contas(bigint[]);
create function public.prontidao_omie_das_contas(p_ids bigint[])
returns table (id bigint, app text, fora boolean, faltas text[], envio text)
language sql
stable
set search_path = ''
as $$
  select p.id, p.app, p.fora, p.faltas,
         (select e.estado from public.omie_envio_contas ec join public.omie_envios e on e.id = ec.envio_id
           where ec.conta_id = p.id
           order by (e.estado = 'enviado') desc, e.atualizado_em desc limit 1)
    from public.prontidao_omie() p where p.id = any (p_ids);
$$;

-- 8. Título enviado que mudou no ProDoctor e já tem baixa no Omie: pendência, não volta para a fila. Fecha sozinha
--    quando deixa de ser assim; resolvida à mão, o Hub aceita o ProDoctor de agora como a nova origem.
create function public.conferir_envios_do_omie()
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
  ),
  novas as (
    insert into public.pendencias (tipo, empresa, referencia, descricao, detalhes)
    select d.tipo, d.empresa, d.referencia, d.descricao, d.detalhes
      from devidas d
     where not exists (select 1 from public.pendencias p
                        where p.tipo = d.tipo and p.empresa = d.empresa and p.referencia = d.referencia and p.estado = 'aberta')
    returning 1
  ),
  resolvidas as (
    update public.pendencias p
       set estado = 'resolvida', resolvido_em = now(), justificativa = 'O título não está mais divergente.'
     where p.tipo = 'titulo_do_omie_mudou_com_baixa' and p.estado = 'aberta'
       and not exists (select 1 from devidas d where d.empresa = p.empresa and d.referencia = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 9. resolver_pendencia: igual à versão de 20261204131101_omie_de_para.sql, mais o aceite da divergência do título
--    com baixa (a origem passa a ser o ProDoctor de agora, então a pendência não reabre).
create or replace function public.resolver_pendencia(p_id bigint, p_usuario uuid, p_justificativa text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.pendencias;
  v_justificativa text := btrim(coalesce(p_justificativa, ''));
begin
  if v_justificativa = '' then
    raise exception 'resolver pendência exige justificativa';
  end if;
  if length(v_justificativa) > 1000 then
    raise exception 'justificativa com mais de 1000 caracteres';
  end if;

  select * into v from public.pendencias where id = p_id for update;
  if not found then
    raise exception 'pendência % não existe', p_id;
  end if;
  if v.estado <> 'aberta' then
    raise exception 'pendência % não está aberta', p_id;
  end if;
  if v.tipo ~ '_(sem_par|ambiguo)$' then
    raise exception 'pendência de de-para fecha corrigindo o cadastro, não à mão';
  end if;
  if v.tipo = 'item_sem_categoria' then
    raise exception 'pendência de item sem categoria fecha ligando o item a uma categoria, não à mão';
  end if;
  if v.tipo = 'item_sem_grupo_do_dre' then
    raise exception 'pendência de item sem grupo do DRE fecha ligando o item a um grupo, não à mão';
  end if;
  if v.tipo = 'convenio_sem_unidade' then
    raise exception 'pendência de convênio sem unidade fecha escolhendo a unidade em Cadastros, não à mão';
  end if;
  if v.tipo = 'item_sem_categoria_do_omie' then
    raise exception 'pendência de item sem categoria do Omie fecha ligando o item em Categorias, não à mão';
  end if;
  if v.tipo = 'unidade_sem_departamento_do_omie' then
    raise exception 'pendência de unidade sem departamento fecha escolhendo o departamento em Cadastros → Omie, não à mão';
  end if;
  if v.tipo = 'titulo_do_omie_mudou_com_baixa' then
    update public.omie_envios e
       set origem = coalesce(v.detalhes -> 'depois', 'null'::jsonb), atualizado_em = now()
     where e.chave = v.referencia and e.estado = 'enviado';
  end if;

  update public.pendencias
     set estado = 'resolvida', resolvido_em = now(), resolvido_por = p_usuario, justificativa = v_justificativa
   where id = p_id;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'pendencia_resolvida', 'pendencias', p_id::text,
          jsonb_build_object('tipo', v.tipo, 'empresa', v.empresa, 'referencia', v.referencia,
                             'justificativa', v_justificativa));
end;
$$;

-- 10. Fechado ao navegador (ADR-0002).
alter table public.conta_corrente_omie_da_unidade enable row level security;
alter table public.conta_corrente_omie_da_unidade force row level security;
alter table public.omie_envios enable row level security;
alter table public.omie_envios force row level security;
alter table public.omie_envio_contas enable row level security;
alter table public.omie_envio_contas force row level security;
revoke all on public.conta_corrente_omie_da_unidade, public.omie_envios, public.omie_envio_contas
  from public, anon, authenticated;
grant select, insert, update, delete on public.conta_corrente_omie_da_unidade, public.omie_envios,
                                       public.omie_envio_contas to service_role;

revoke execute on function public.definir_envio_ligado(text, boolean, uuid) from public, anon, authenticated;
revoke execute on function public.conta_corrente_omie_valida(text, text) from public, anon, authenticated;
revoke execute on function public.definir_conta_corrente_da_unidade(text, text, uuid) from public, anon, authenticated;
revoke execute on function public.prontidao_omie() from public, anon, authenticated;
revoke execute on function public.titulo_do_omie_com_baixa(text, text, text) from public, anon, authenticated;
revoke execute on function public.titulos_do_omie() from public, anon, authenticated;
revoke execute on function public.fila_do_omie(text[]) from public, anon, authenticated;
revoke execute on function public.chaves_do_omie_das_contas(bigint[]) from public, anon, authenticated;
revoke execute on function public.registrar_envio_omie(text, text, text, text, bigint[], jsonb, jsonb, text, text, jsonb, uuid)
  from public, anon, authenticated;
revoke execute on function public.registrar_cancelamento_omie(text, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.registrar_cadastro_criado_no_omie(text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.prontidao_omie_das_contas(bigint[]) from public, anon, authenticated;
revoke execute on function public.conferir_envios_do_omie() from public, anon, authenticated;
revoke execute on function public.resolver_pendencia(bigint, uuid, text) from public, anon, authenticated;
grant execute on function public.definir_envio_ligado(text, boolean, uuid) to service_role;
grant execute on function public.conta_corrente_omie_valida(text, text) to service_role;
grant execute on function public.definir_conta_corrente_da_unidade(text, text, uuid) to service_role;
grant execute on function public.prontidao_omie() to service_role;
grant execute on function public.titulo_do_omie_com_baixa(text, text, text) to service_role;
grant execute on function public.titulos_do_omie() to service_role;
grant execute on function public.fila_do_omie(text[]) to service_role;
grant execute on function public.chaves_do_omie_das_contas(bigint[]) to service_role;
grant execute on function public.registrar_envio_omie(text, text, text, text, bigint[], jsonb, jsonb, text, text, jsonb, uuid)
  to service_role;
grant execute on function public.registrar_cancelamento_omie(text, jsonb, uuid) to service_role;
grant execute on function public.registrar_cadastro_criado_no_omie(text, text, text, text, uuid) to service_role;
grant execute on function public.prontidao_omie_das_contas(bigint[]) to service_role;
grant execute on function public.conferir_envios_do_omie() to service_role;
grant execute on function public.resolver_pendencia(bigint, uuid, text) to service_role;
