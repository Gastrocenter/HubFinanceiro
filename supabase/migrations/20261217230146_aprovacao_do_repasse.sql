-- Issue 51 (fase 1.2 do plano pós-reunião): o repasse do médico só vai ao Omie depois de aprovado por quem tem
-- `aprovar_despesa`. A aprovação guarda a origem do título (valor, lotes, débito, quem recebe) e vale só para ela: se o
-- ProDoctor mudar o mês, o título volta a esperar aprovação. Devolver pede motivo. Cada decisão vai para a auditoria.

-- 1. As decisões, uma linha por clique (a última vale). Só o servidor lê e grava.
create table public.omie_aprovacoes (
  id bigint generated always as identity primary key,
  chave text not null,
  decisao text not null check (decisao in ('aprovado', 'devolvido')),
  origem jsonb not null,
  motivo text check (motivo is null or length(motivo) <= 500),
  usuario_id uuid references auth.users (id) on delete set null,
  decidido_em timestamptz not null default now(),
  check (decisao = 'aprovado' or nullif(btrim(coalesce(motivo, '')), '') is not null)
);
create index omie_aprovacoes_chave_idx on public.omie_aprovacoes (chave, id desc);
create index omie_aprovacoes_usuario_id_idx on public.omie_aprovacoes (usuario_id);
alter table public.omie_aprovacoes enable row level security;
revoke all on public.omie_aprovacoes from public, anon, authenticated;

-- 2. Os títulos do Omie: igual a 20261217103624, com o bloqueio `sem_aprovacao` ou `devolvido` no repasse.
create or replace function public.titulos_do_omie()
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
  -- Repasses: um título por médico, unidade e mês, com o valor a pagar depois do débito. Débito não vira título.
  mensal as materialized (
    select m.*, public.app_da_unidade(m.unidade) as v_app,
           (to_date(m.mes || '-20', 'YYYY-MM-DD') + interval '1 month')::date as v_venc,
           'HUB-RPM-' || coalesce(upper(m.unidade), 'SEM') || '-'
             || coalesce(m.profissional_id::text, 'N' || upper(left(md5(m.nome_profissional_origem), 12))) || '-'
             || replace(m.mes, '-', '') as v_chave
      from public.repasse_mensal_por_unidade() m
     where m.a_pagar > 0
  ),
  repasses as materialized (
    select p.v_chave, p.v_app, p.unidade as v_unidade, p.v_venc, p.mes as v_mes, p.lotes as v_lotes,
           p.profissional_id as v_prof, p.nome_profissional_origem as v_nome_origem,
           round(p.a_pagar / 100.0, 2) as v_valor, p.anterior as v_anterior, p.do_mes as v_do_mes,
           m.nome as v_medico, coalesce(m.cnpj, m.cpf) as v_documento, m.cpf as v_cpf, nullif(btrim(m.razao_social), '') as v_razao,
           'HUB-MEDICO-' || coalesce(p.profissional_id::text, 'X') as v_integracao,
           (select r.codigo_omie from public.omie_registros r
             where r.app = p.v_app and r.tipo = 'cliente' and not r.excluido and coalesce(m.cnpj, m.cpf) is not null
               and regexp_replace(upper(coalesce(r.dados ->> 'cnpj_cpf', '')), '[^0-9A-Z]', '', 'g') = coalesce(m.cnpj, m.cpf)
             order by r.codigo_omie limit 1) as v_ligado
      from mensal p
      left join public.profissionais m on m.id = p.profissional_id
     where exists (select 1 from public.omie_envios e where e.chave = p.v_chave and e.estado = 'enviado')
        -- Entra o mês de repasse que começa a partir da data de corte, como era com o lote (não o vencimento: o
        -- repasse de um mês antes do corte, que vence depois dele, não entra).
        or to_date(p.mes || '-01', 'YYYY-MM-DD') >= (select min(a.data_de_corte) from public.omie_apps a
                         where a.data_de_corte is not null and (p.v_app is null or a.codigo = p.v_app))
  ),
  repasses_calculados as (
    select r.v_chave, r.v_app, r.v_unidade, 'pagar'::text as v_natureza, 'repasse'::text as v_tipo, '{}'::bigint[] as v_contas,
           r.v_lotes as v_numeros, r.v_venc, r.v_valor, 'pagar'::text as v_ndp, public.item_do_repasse() as v_item,
           (select k.nome from public.categoria_do_item i join public.categorias k on k.id = i.categoria_id
             where i.natureza = 'pagar' and i.item = public.item_do_repasse()) as v_categoria,
           (select l.codigo_omie from public.categoria_omie_do_item l
             where l.natureza = 'pagar' and l.item = public.item_do_repasse()) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = r.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d where d.unidade = r.v_unidade) as v_cc,
           coalesce(case when r.v_documento is not null then r.v_razao end, r.v_medico, r.v_nome_origem) as v_cliente_nome,
           r.v_ligado, r.v_integracao, r.v_documento,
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
             case when r.v_documento is null or r.v_razao is null then 'medico_sem_pj' end,
             case when r.v_valor <= 0 then 'valor' end], null) as v_bloqueios,
           jsonb_build_object(
             'vencimento', r.v_venc, 'valor', r.v_valor::text, 'unidade', r.v_unidade,
             'item', 'pagar:' || public.item_do_repasse(), 'mes', r.v_mes, 'lotes', to_jsonb(r.v_lotes),
             'anterior', r.v_anterior::text, 'do_mes', r.v_do_mes::text,
             -- Vários médicos recebem pelo mesmo CNPJ (EquipeDoc): o título diz de quem é o repasse (issue 46).
             'medico', coalesce(r.v_medico, r.v_nome_origem),
             'cliente', 'Médico|' || coalesce(case when r.v_documento is not null then r.v_razao end, r.v_medico, r.v_nome_origem)
                        || coalesce(' (' || coalesce(public.cpf_mascarado(r.v_cpf), r.v_documento) || ')', '')) as v_origem
      from repasses r
  ),
  -- Issue 51: o repasse só vai ao Omie aprovado. Vale a última decisão sobre a chave, e só se foi tomada sobre a mesma
  -- origem de agora: mudou o valor, o lote ou quem recebe, volta a esperar aprovação.
  decisoes as materialized (
    select distinct on (a.chave) a.chave as v_chave, a.decisao as v_decisao, a.origem as v_origem
      from public.omie_aprovacoes a
     order by a.chave, a.id desc
  ),
  atuais_dos_repasses as (
    select r.v_chave, r.v_app, r.v_unidade, r.v_natureza, r.v_tipo, r.v_contas, r.v_numeros, r.v_venc, r.v_valor, r.v_ndp,
           r.v_item, r.v_categoria, r.v_cat, r.v_dep, r.v_cc, r.v_cliente_nome, r.v_ligado, r.v_integracao, r.v_documento,
           r.v_a_criar,
           r.v_bloqueios || case when d.v_decisao is null or d.v_origem is distinct from r.v_origem then array['sem_aprovacao']
                                 when d.v_decisao = 'devolvido' then array['devolvido']
                                 else '{}'::text[] end as v_bloqueios,
           r.v_origem
      from repasses_calculados r
      left join decisoes d on d.v_chave = r.v_chave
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

-- 3. Aprovar ou devolver um repasse da fila. O valor é o que a pessoa viu na tela: se o banco diz outro, recusa.
create function public.registrar_aprovacao_omie(p_chave text, p_decisao text, p_valor numeric, p_motivo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  t record;
  v_ultima public.omie_aprovacoes;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_acao text := 'repasse_aprovado';
begin
  if p_decisao is null or p_decisao not in ('aprovado', 'devolvido') then raise exception 'decisão inválida: %', p_decisao; end if;
  if p_decisao = 'devolvido' and v_motivo is null then raise exception 'Escreva o motivo da devolução.'; end if;
  if p_decisao = 'aprovado' then v_motivo := null; else v_acao := 'repasse_devolvido'; end if;
  select * into t from public.fila_do_omie(array[p_chave]) f limit 1;
  if t.chave is null then raise exception 'O repasse não está esperando envio ao Omie.'; end if;
  if t.tipo <> 'repasse' then raise exception 'Só o repasse passa por aprovação aqui.'; end if;
  if p_valor is distinct from t.valor then
    raise exception 'O valor mudou para R$ % desde que a tela abriu. Recarregue e confira.', t.valor;
  end if;

  select * into v_ultima from public.omie_aprovacoes a where a.chave = p_chave order by a.id desc limit 1;
  if v_ultima.id is not null and v_ultima.decisao = p_decisao and v_ultima.origem = t.origem
     and v_ultima.motivo is not distinct from v_motivo then
    return false;
  end if;

  insert into public.omie_aprovacoes (chave, decisao, origem, motivo, usuario_id)
  values (p_chave, p_decisao, t.origem, v_motivo, p_usuario);
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, v_acao, 'omie_envios', p_chave,
          jsonb_build_object('chave', p_chave, 'app', t.app, 'valor', t.valor::text, 'mes', t.origem ->> 'mes',
                             'medico', t.origem ->> 'medico', 'unidade', t.unidade, 'motivo', v_motivo));
  return true;
end;
$$;

-- 4. Os repasses de um mês no Omie, para a tela de repasses: um por médico e unidade, com o estado e a última decisão.
create function public.repasses_do_mes_no_omie(p_mes text)
returns table (chave text, profissional_id bigint, unidade text, app text, valor numeric, bloqueios text[], situacao text,
               erro text, codigo_omie text, envio_ligado boolean, decisao text, motivo text, decidido_em timestamptz,
               decidido_por text)
language sql
stable
set search_path = ''
as $$
  select t.chave, substring(t.chave from '^HUB-RPM-[A-Z]+-([0-9]+)-')::bigint, t.unidade, t.app, t.valor, t.bloqueios,
         t.situacao, t.erro, t.codigo_omie, t.envio_ligado, d.decisao, d.motivo, d.decidido_em,
         coalesce(nullif(btrim(u.raw_user_meta_data ->> 'nome'), ''), split_part(u.email, '@', 1))
    from public.titulos_do_omie() t
    left join lateral (select a.decisao, a.motivo, a.decidido_em, a.usuario_id from public.omie_aprovacoes a
                        where a.chave = t.chave order by a.id desc limit 1) d on true
    left join auth.users u on u.id = d.usuario_id
   where t.tipo = 'repasse' and t.chave like 'HUB-RPM-%-' || replace(p_mes, '-', '');
$$;

revoke execute on function public.registrar_aprovacao_omie(text, text, numeric, text, uuid) from public, anon, authenticated;
revoke execute on function public.repasses_do_mes_no_omie(text) from public, anon, authenticated;
grant execute on function public.registrar_aprovacao_omie(text, text, numeric, text, uuid) to service_role;
grant execute on function public.repasses_do_mes_no_omie(text) to service_role;
