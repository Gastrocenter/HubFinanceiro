-- Issue 27, ADR-0006: o repasse médico vira conta a pagar no Omie, gerada pelo Hub a partir do relatório de repasses
-- (o ProDoctor quase não lança o repasse nas próprias contas).
--
-- Cada título de repasse (`titulos_repasse`: um lote de um profissional) vira um título do Omie por unidade que tem
-- parte nele, com a chave HUB-RP-<UNIDADE>-<id do título de repasse> (SEM, se a parte é de convênio sem unidade).
-- A parte de cada unidade é a soma exata das linhas dela, arredondada uma vez; a maior parte absorve a diferença de
-- centavo, para as partes somarem o lote ao centavo. O vencimento é a data do repasse. O fornecedor é o médico PJ,
-- com o CNPJ e a razão social do Hub (issue 25): se o app já tem um cadastro com esse CNPJ, o título vai nele; senão
-- o envio cria o cadastro HUB-MEDICO-<id do profissional> com o CNPJ.
--
-- Entra o repasse com data a partir da data de corte do app (ou já enviado). Sem data de corte, o repasse não entra:
-- ao contrário da conta, ele não tem "em aberto" para dizer o que ainda falta pagar.
--
-- O repasse lançado à mão nas contas do ProDoctor (conta a pagar com "repasse" no item, do mesmo médico e do mesmo mês
-- de um repasse do Hub) sai da fila e vira pendência, para o repasse não ir em dobro. Resolver a pendência à mão diz
-- "não é o mesmo repasse": a conta volta para a fila.

-- 1. O título do Omie ganha o tipo 'repasse', que não tem conta do ProDoctor por trás.
alter table public.omie_envios drop constraint omie_envios_tipo_check;
alter table public.omie_envios add constraint omie_envios_tipo_check check (tipo in ('conta', 'taxa_de_cartao', 'repasse'));

-- O item do plano cuja categoria (do Hub e do Omie) o repasse usa.
create function public.item_do_repasse()
returns text
language sql
immutable
set search_path = ''
as $$ select 'Repasse Honorários Médicos'::text $$;

-- 2. As contas do ProDoctor que são repasse lançado à mão. `aceita`: uma pessoa resolveu a pendência dizendo que não é
--    o mesmo repasse (a resolução automática não conta).
create function public.repasses_lancados_a_mao()
returns table (id bigint, chave text, empresa text, mes text, profissional_id bigint, profissional text, item text,
               aceita boolean)
language sql
stable
set search_path = ''
as $$
  with contas as materialized (
    select r.id, c.empresa, 'PD-' || upper(c.empresa) || '-' || c.codigo_local || '-' || c.numero as chave,
           to_char(r.data_vencimento, 'YYYY-MM') as mes, r.item, public.nome_comparavel(c.cliente_fornecedor) as nome
      from public.contas_do_resultado('todas') r
      join public.contas_pagar_receber c on c.id = r.id
     where not r.fora and r.natureza_do_plano = 'pagar' and public.nome_comparavel(r.item) like '%repasse%'
       and public.nome_comparavel(c.cliente_fornecedor) <> ''
  ),
  casadas as (
    select distinct on (k.id) k.id, k.chave, k.empresa, k.mes, t.profissional_id,
           coalesce(p.nome, t.nome_profissional_origem) as profissional, k.item
      from contas k
      join public.titulos_repasse t on t.ativo and t.mes = k.mes
      left join public.profissionais p on p.id = t.profissional_id
     where k.nome in (public.nome_comparavel(t.nome_profissional_origem), public.nome_comparavel(p.nome),
                      public.nome_comparavel(p.razao_social))
     order by k.id, t.id
  )
  select c.id, c.chave, c.empresa, c.mes, c.profissional_id, c.profissional, c.item,
         exists (select 1 from public.pendencias x
                  where x.tipo = 'repasse_lancado_a_mao' and x.referencia = c.chave and x.estado = 'resolvida'
                    and x.justificativa is distinct from 'A conta não é mais um repasse lançado à mão.')
    from casadas c;
$$;

-- 3. titulos_do_omie ganha os repasses e a coluna `cliente_documento` (o CNPJ do médico, para criar o cadastro).
--    A parte das contas é igual à de 20261204154429_envio_omie_sem_paciente.sql, mais: o repasse lançado à mão sai,
--    e as contas de um título que sumiu viram '{}' em vez de null.
drop function public.chaves_do_omie_das_contas(bigint[]);
drop function public.fila_do_omie(text[]);
drop function public.titulos_do_omie();

create function public.titulos_do_omie()
returns table (chave text, app text, unidade text, natureza text, tipo text, contas bigint[], numeros text[],
               vencimento date, valor numeric, natureza_do_plano text, item text, categoria text,
               codigo_categoria text, codigo_departamento text, id_conta_corrente text,
               cliente_nome text, cliente_codigo_omie text, cliente_integracao text, cliente_documento text,
               cliente_a_criar boolean, bloqueios text[], situacao text, origem jsonb, enviado jsonb, codigo_omie text,
               erro text, envio_ligado boolean)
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
  a_mao as materialized (
    select m.id as v_id from public.repasses_lancados_a_mao() m where not m.aceita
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
       -- Repasse lançado à mão: sai da fila (vira pendência), a não ser que já esteja num título enviado.
       and (not exists (select 1 from a_mao m where m.v_id = r.id) or exists (select 1 from ativas x where x.v_conta = r.id))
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
             -- Particular nunca entra com nome aqui (ADR-0005).
             'cliente', case when t.v_taxa then 'Operadora de cartão'
                             when t.v_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')
                               then coalesce(t.v_tipo, '') || '|' || coalesce(t.v_nome, '')
                             else 'Paciente particular' end) as v_origem
      from titulos t
  ),
  atuais_das_contas as (
    select c.v_chave, c.v_app, c.v_unidade, c.v_natureza, case when c.v_taxa then 'taxa_de_cartao' else 'conta' end as v_tipo,
           c.v_contas, c.v_numeros, c.v_venc, c.v_valor, c.v_ndp, c.v_item, c.v_categoria,
           (select l.codigo_omie from public.categoria_omie_do_item l where l.natureza = c.v_ndp and l.item = c.v_item) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = c.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d where d.unidade = c.v_unidade) as v_cc,
           c.v_cliente_nome, c.v_ligado, c.v_integracao, null::text as v_documento,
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
  -- Repasses: a parte exata de cada título de repasse em cada unidade do convênio.
  partes as materialized (
    select t.id as v_titulo, t.numero_repasse as v_lote, t.data_repasse as v_venc, t.profissional_id as v_prof,
           t.nome_profissional_origem as v_nome_origem, c.unidade as v_unidade, sum(r.valor_repassado_medico) as v_exato
      from public.titulos_repasse t
      join public.repasses r on r.empresa = t.empresa and r.numero_repasse = t.numero_repasse
                            and r.nome_profissional_origem = t.nome_profissional_origem and r.visto_na_ultima_sync
      left join public.convenios c on c.id = r.convenio_id
     where t.ativo
     group by t.id, c.unidade
  ),
  -- Cada parte arredondada uma vez; a maior absorve o centavo que falta para somar o lote arredondado.
  partes_em_centavos as materialized (
    select p.*, public.app_da_unidade(p.v_unidade) as v_app,
           'HUB-RP-' || coalesce(upper(p.v_unidade), 'SEM') || '-' || p.v_titulo as v_chave,
           round(p.v_exato, 2)
             + case when row_number() over (partition by p.v_titulo order by p.v_exato desc, p.v_unidade nulls last) = 1
                    then round(sum(p.v_exato) over (partition by p.v_titulo), 2)
                         - sum(round(p.v_exato, 2)) over (partition by p.v_titulo)
                    else 0 end as v_valor
      from partes p
  ),
  repasses as materialized (
    select p.*, m.nome as v_medico, m.cnpj as v_cnpj, nullif(btrim(m.razao_social), '') as v_razao,
           'HUB-MEDICO-' || coalesce(p.v_prof::text, 'X') as v_integracao,
           (select r.codigo_omie from public.omie_registros r
             where r.app = p.v_app and r.tipo = 'cliente' and not r.excluido and m.cnpj is not null
               and regexp_replace(upper(coalesce(r.dados ->> 'cnpj_cpf', '')), '[^0-9A-Z]', '', 'g') = m.cnpj
             order by r.codigo_omie limit 1) as v_ligado
      from partes_em_centavos p
      left join public.profissionais m on m.id = p.v_prof
     where exists (select 1 from public.omie_envios e where e.chave = p.v_chave and e.estado = 'enviado')
        or p.v_venc >= (select min(a.data_de_corte) from public.omie_apps a
                         where a.data_de_corte is not null and (p.v_app is null or a.codigo = p.v_app))
  ),
  atuais_dos_repasses as (
    select r.v_chave, r.v_app, r.v_unidade, 'pagar'::text as v_natureza, 'repasse'::text as v_tipo, '{}'::bigint[] as v_contas,
           array[r.v_lote] as v_numeros, r.v_venc, r.v_valor, 'pagar'::text as v_ndp, public.item_do_repasse() as v_item,
           (select k.nome from public.categoria_do_item i join public.categorias k on k.id = i.categoria_id
             where i.natureza = 'pagar' and i.item = public.item_do_repasse()) as v_categoria,
           (select l.codigo_omie from public.categoria_omie_do_item l
             where l.natureza = 'pagar' and l.item = public.item_do_repasse()) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = r.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d where d.unidade = r.v_unidade) as v_cc,
           coalesce(case when r.v_cnpj is not null then r.v_razao end, r.v_medico, r.v_nome_origem) as v_cliente_nome,
           r.v_ligado, r.v_integracao, r.v_cnpj as v_documento,
           r.v_ligado is null and not exists (select 1 from public.omie_registros x
                                               where x.app = r.v_app and x.tipo = 'cliente' and not x.excluido
                                                 and x.codigo_integracao = r.v_integracao) as v_a_criar,
           array_remove(array[
             case when r.v_app is null then 'unidade' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.categoria_omie_do_item l
                      join public.categorias_omie_lancaveis k on k.codigo = l.codigo_omie and k.natureza = l.natureza
                     where l.natureza = 'pagar' and l.item = public.item_do_repasse() and k.app = r.v_app)
                  then 'categoria' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.departamento_omie_da_unidade d
                     where d.unidade = r.v_unidade and public.departamento_omie_valido(r.v_app, d.codigo_omie))
                  then 'departamento' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.conta_corrente_omie_da_unidade d
                     where d.unidade = r.v_unidade and public.conta_corrente_omie_valida(r.v_app, d.codigo_omie))
                  then 'conta_corrente' end,
             case when r.v_cnpj is null or r.v_razao is null then 'medico_sem_pj' end,
             case when r.v_valor <= 0 then 'valor' end], null) as v_bloqueios,
           jsonb_build_object(
             'vencimento', r.v_venc, 'valor', r.v_valor::text, 'unidade', r.v_unidade,
             'item', 'pagar:' || public.item_do_repasse(), 'repasse', r.v_titulo, 'lote', r.v_lote,
             'cliente', 'Médico|' || coalesce(case when r.v_cnpj is not null then r.v_razao end, r.v_medico, r.v_nome_origem)
                        || coalesce(' (' || r.v_cnpj || ')', '')) as v_origem
      from repasses r
  ),
  atuais as (
    select * from atuais_das_contas
    union all
    select * from atuais_dos_repasses
  ),
  juntos as (
    select coalesce(t.v_chave, e.chave) as v_chave, coalesce(t.v_app, e.app) as v_app, t.v_unidade,
           coalesce(t.v_natureza, e.natureza) as v_natureza, coalesce(t.v_tipo, e.tipo) as v_tipo,
           coalesce(t.v_contas, (select array_agg(ec.conta_id order by ec.conta_id) from public.omie_envio_contas ec
                                  where ec.envio_id = e.id), '{}') as v_contas,
           t.v_numeros, coalesce(t.v_venc, (e.origem ->> 'vencimento')::date) as v_venc,
           coalesce(t.v_valor, (e.origem ->> 'valor')::numeric) as v_valor, t.v_ndp, t.v_item, t.v_categoria,
           t.v_cat, t.v_dep, t.v_cc, t.v_cliente_nome, t.v_ligado, t.v_integracao, t.v_documento, t.v_a_criar,
           case when t.v_chave is null then array['saiu_do_prodoctor'] else t.v_bloqueios end as v_bloqueios,
           t.v_origem, e.estado as v_estado, e.origem as v_enviado, e.codigo_omie as v_codigo, e.ultimo_erro as v_erro
      from atuais t
      full join public.omie_envios e on e.chave = t.v_chave
     where t.v_chave is not null or e.estado = 'enviado'
  )
  select j.v_chave, j.v_app, j.v_unidade, j.v_natureza, j.v_tipo, j.v_contas, j.v_numeros, j.v_venc, j.v_valor,
         j.v_ndp, j.v_item, j.v_categoria, j.v_cat, j.v_dep, j.v_cc, j.v_cliente_nome, j.v_ligado, j.v_integracao,
         j.v_documento, coalesce(j.v_a_criar, false), j.v_bloqueios,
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

-- Igual à versão de 20261204154019_envio_omie.sql, com a coluna nova.
create function public.fila_do_omie(p_chaves text[] default null)
returns table (chave text, app text, unidade text, natureza text, tipo text, contas bigint[], numeros text[],
               vencimento date, valor numeric, natureza_do_plano text, item text, categoria text,
               codigo_categoria text, codigo_departamento text, id_conta_corrente text,
               cliente_nome text, cliente_codigo_omie text, cliente_integracao text, cliente_documento text,
               cliente_a_criar boolean, bloqueios text[], situacao text, origem jsonb, enviado jsonb, codigo_omie text,
               erro text, envio_ligado boolean)
language sql
stable
set search_path = ''
as $$
  select t.* from public.titulos_do_omie() t
   where t.situacao in ('nova', 'erro', 'mudou')
     and (p_chaves is null or t.chave = any (p_chaves))
   order by t.vencimento, t.chave;
$$;

create function public.chaves_do_omie_das_contas(p_ids bigint[])
returns table (chave text)
language sql
stable
set search_path = ''
as $$
  select distinct t.chave from public.fila_do_omie() t where t.contas && p_ids;
$$;

-- 4. registrar_envio_omie: igual à versão de 20261204154019_envio_omie.sql, mas o repasse vai sem conta.
create or replace function public.registrar_envio_omie(p_chave text, p_app text, p_natureza text, p_tipo text, p_contas bigint[],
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
  if p_tipo is distinct from 'repasse' and (p_contas is null or cardinality(p_contas) = 0) then
    raise exception 'título sem conta: %', p_chave;
  end if;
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
      insert into public.omie_envio_contas (envio_id, conta_id) select v_id, unnest(coalesce(p_contas, '{}'));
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
  insert into public.omie_envio_contas (envio_id, conta_id) select v_id, unnest(coalesce(p_contas, '{}'));

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'titulo_enviado_ao_omie', 'omie_envios', p_chave,
          jsonb_build_object('chave', p_chave, 'app', p_app, 'natureza', p_natureza, 'codigo_omie', p_codigo_omie,
                             'reenvio', coalesce(v.estado = 'enviado', false), 'antes', v.origem, 'depois', p_origem,
                             'contas', to_jsonb(p_contas), 'payload', p_payload, 'resposta', p_resposta));
end;
$$;

-- 5. conferir_envios_do_omie: igual à versão de 20261204154019_envio_omie.sql, mais a pendência do repasse lançado à
--    mão (abre quando a conta casa com um repasse do Hub e fecha sozinha quando deixa de casar).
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
       set estado = 'resolvida', resolvido_em = now(),
           justificativa = case p.tipo when 'repasse_lancado_a_mao' then 'A conta não é mais um repasse lançado à mão.'
                                       else 'O título não está mais divergente.' end
     where p.tipo in ('titulo_do_omie_mudou_com_baixa', 'repasse_lancado_a_mao') and p.estado = 'aberta'
       and not exists (select 1 from devidas d where d.tipo = p.tipo and d.empresa = p.empresa and d.referencia = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 6. Fechado ao navegador (ADR-0002).
revoke execute on function public.item_do_repasse() from public, anon, authenticated;
revoke execute on function public.repasses_lancados_a_mao() from public, anon, authenticated;
revoke execute on function public.titulos_do_omie() from public, anon, authenticated;
revoke execute on function public.fila_do_omie(text[]) from public, anon, authenticated;
revoke execute on function public.chaves_do_omie_das_contas(bigint[]) from public, anon, authenticated;
grant execute on function public.item_do_repasse() to service_role;
grant execute on function public.repasses_lancados_a_mao() to service_role;
grant execute on function public.titulos_do_omie() to service_role;
grant execute on function public.fila_do_omie(text[]) to service_role;
grant execute on function public.chaves_do_omie_das_contas(bigint[]) to service_role;
