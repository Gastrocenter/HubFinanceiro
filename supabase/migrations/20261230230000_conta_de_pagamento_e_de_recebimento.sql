-- Issue 57: a conta corrente do Omie é escolhida por unidade e por natureza (pedido do usuário em 30/12/2026): uma para as
-- contas a pagar e o repasse, outra para as contas a receber. A escolha que já existia vale para as duas até alguém mudar.

-- 1. Uma linha por unidade e natureza.
alter table public.conta_corrente_omie_da_unidade
  add column natureza text not null default 'pagar' check (natureza in ('pagar', 'receber'));
alter table public.conta_corrente_omie_da_unidade drop constraint conta_corrente_omie_da_unidade_pkey;
alter table public.conta_corrente_omie_da_unidade add primary key (unidade, natureza);
insert into public.conta_corrente_omie_da_unidade (unidade, natureza, codigo_omie)
select d.unidade, 'receber', d.codigo_omie from public.conta_corrente_omie_da_unidade d;
alter table public.conta_corrente_omie_da_unidade alter column natureza drop default;

-- 2. Escolher a conta. Sem `p_natureza`, vale para as duas, como antes.
drop function public.definir_conta_corrente_da_unidade(text, text, uuid);
create function public.definir_conta_corrente_da_unidade(p_unidade text, p_codigo text, p_usuario uuid, p_natureza text default null)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_app text := public.app_da_unidade(p_unidade);
  v_natureza text;
  v_antes text;
  v_mudou boolean := false;
begin
  if p_unidade is null or p_unidade not in ('stella', 'sabin') then
    raise exception 'unidade inválida: %', coalesce(p_unidade, 'null');
  end if;
  if p_natureza is not null and p_natureza not in ('pagar', 'receber') then
    raise exception 'natureza inválida: %', p_natureza;
  end if;
  if v_app is null then
    raise exception 'a unidade % não tem app do Omie', p_unidade;
  end if;
  if p_codigo is not null and not public.conta_corrente_omie_valida(v_app, p_codigo) then
    raise exception 'a conta corrente % não existe ativa no app %', p_codigo, v_app;
  end if;

  foreach v_natureza in array case when p_natureza is null then array['pagar', 'receber'] else array[p_natureza] end loop
    v_antes := (select d.codigo_omie from public.conta_corrente_omie_da_unidade d
                 where d.unidade = p_unidade and d.natureza = v_natureza for update);
    continue when v_antes is not distinct from p_codigo;
    if p_codigo is null then
      delete from public.conta_corrente_omie_da_unidade d where d.unidade = p_unidade and d.natureza = v_natureza;
    else
      insert into public.conta_corrente_omie_da_unidade (unidade, natureza, codigo_omie) values (p_unidade, v_natureza, p_codigo)
      on conflict (unidade, natureza) do update set codigo_omie = excluded.codigo_omie, atualizado_em = now();
    end if;
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_usuario, 'conta_corrente_do_omie_alterada', 'conta_corrente_omie_da_unidade', p_unidade,
            jsonb_build_object('unidade', p_unidade, 'app', v_app, 'natureza', v_natureza, 'antes', v_antes, 'depois', p_codigo));
    v_mudou := true;
  end loop;
  return v_mudou;
end;
$$;

-- 3. A falta 'conta_corrente' olha a conta da natureza. Igual a 20261229210000, mais isso.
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
           c.natureza as v_da_conta, c.natureza_do_plano as v_natureza, c.item as v_item, c.fora as v_fora,
           c.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome
      from public.contas_do_resultado('todas') c
      -- O mesmo que app_da_unidade, numa junção só.
      left join lateral (select x.codigo from public.omie_apps x where c.unidade = any (x.unidades)
                          order by x.codigo limit 1) a on true
  ),
  categoria_ok as materialized (
    select l.natureza as v_natureza, l.item as v_item, k.app as v_app
      from public.categoria_omie_do_item l
      join public.categorias_omie_lancaveis k on k.app = l.app and k.codigo = l.codigo_omie and k.natureza = l.natureza
  ),
  departamento_ok as materialized (
    select d.unidade as v_unidade
      from public.departamento_omie_da_unidade d
     where public.departamento_omie_valido(public.app_da_unidade(d.unidade), d.codigo_omie)
  ),
  conta_corrente_ok as materialized (
    select d.unidade as v_unidade, d.natureza as v_natureza
      from public.conta_corrente_omie_da_unidade d
     where public.conta_corrente_omie_valida(public.app_da_unidade(d.unidade), d.codigo_omie)
  )
  select c.v_id, c.v_unidade, c.v_app, c.v_natureza, c.v_item, c.v_fora,
         case when c.v_fora then '{}'::text[] else array_remove(array[
           case when c.v_app is null then 'unidade' end,
           case when c.v_app is not null and not exists (select 1 from categoria_ok k
                                                          where k.v_natureza = c.v_natureza and k.v_item = c.v_item
                                                            and k.v_app = c.v_app) then 'categoria' end,
           case when c.v_da_conta = 'receber' and c.v_natureza = 'pagar' then 'categoria_de_despesa' end,
           case when c.v_app is not null and not exists (select 1 from departamento_ok d where d.v_unidade = c.v_unidade)
                then 'departamento' end,
           case when c.v_app is not null and not exists (select 1 from conta_corrente_ok d
                                                          where d.v_unidade = c.v_unidade and d.v_natureza = c.v_da_conta)
                then 'conta_corrente' end,
           case when c.v_tipo is distinct from 'Paciente' and c.v_nome is null then 'cliente' end
         ], null) end
    from contas c;
end;
$$;

-- 4. Cada título sai com a conta da natureza dele; o repasse, com a de pagamento. Igual a 20261228170000, mais isso.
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
           r.categoria as v_categoria, r.data_vencimento as v_venc, r.aberta as v_aberta,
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
           min(k.v_categoria) as v_categoria, min(k.v_tipo) as v_tipo, min(k.v_nome) as v_nome,
           bool_and(k.v_aberta) as v_aberta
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
           public.origem_da_conta_no_omie(t.v_venc, t.v_valor, t.v_contas, t.v_unidade, t.v_ndp, t.v_item, t.v_taxa,
                                          t.v_tipo, t.v_nome) as v_origem
      from titulos t
  ),
  -- Issue 51: o repasse e a conta a pagar em aberto só vão ao Omie aprovados. Vale a última decisão sobre a chave, e só
  -- se foi tomada sobre a mesma origem de agora: mudou o valor, o vencimento ou quem recebe, volta a esperar aprovação.
  decisoes as materialized (
    select distinct on (a.chave) a.chave as v_chave, a.decisao as v_decisao, a.origem as v_origem
      from public.omie_aprovacoes a
     order by a.chave, a.id desc
  ),
  atuais_das_contas as (
    select c.v_chave, c.v_app, c.v_unidade, c.v_natureza, case when c.v_taxa then 'taxa_de_cartao' else 'conta' end as v_tipo,
           c.v_contas, c.v_numeros, c.v_venc, c.v_valor, c.v_ndp, c.v_item, c.v_categoria,
           (select l.codigo_omie from public.categoria_omie_do_item l
             where l.app = c.v_app and l.natureza = c.v_ndp and l.item = c.v_item) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = c.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d
             where d.unidade = c.v_unidade and d.natureza = c.v_natureza) as v_cc,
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
             case when j.v_chave is not null then 'ja_enviada' end], null)
           -- Decidido com o usuário em 21/12/2026: a conta a pagar em aberto passa por aprovação no Hub. A taxa de cartão,
           -- a conta a receber e a conta já paga no ProDoctor vão sem.
           || case when not public.conta_pede_aprovacao(c.v_natureza, c.v_taxa, c.v_aberta) then '{}'::text[]
                   when d.v_decisao is null or d.v_origem is distinct from c.v_origem then array['sem_aprovacao']
                   when d.v_decisao = 'devolvido' then array['devolvido']
                   else '{}'::text[] end as v_bloqueios,
           c.v_origem
      from com_cliente c
      left join faltas f on f.v_chave = c.v_chave
      left join ja_enviadas j on j.v_chave = c.v_chave
      left join decisoes d on d.v_chave = c.v_chave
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
             where l.app = r.v_app and l.natureza = 'pagar' and l.item = public.item_do_repasse()) as v_cat,
           (select d.codigo_omie from public.departamento_omie_da_unidade d where d.unidade = r.v_unidade) as v_dep,
           (select d.codigo_omie from public.conta_corrente_omie_da_unidade d
             where d.unidade = r.v_unidade and d.natureza = 'pagar') as v_cc,
           coalesce(case when r.v_documento is not null then r.v_razao end, r.v_medico, r.v_nome_origem) as v_cliente_nome,
           r.v_ligado, r.v_integracao, r.v_documento,
           r.v_ligado is null and not exists (select 1 from public.omie_registros x
                                               where x.app = r.v_app and x.tipo = 'cliente' and not x.excluido
                                                 and x.codigo_integracao = r.v_integracao) as v_a_criar,
           array_remove(array[
             case when r.v_app is null then 'unidade' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.categoria_omie_do_item l
                      join public.categorias_omie_lancaveis k on k.app = l.app and k.codigo = l.codigo_omie and k.natureza = l.natureza
                     where l.app = r.v_app and l.natureza = 'pagar' and l.item = public.item_do_repasse())
                  then 'categoria' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.departamento_omie_da_unidade d
                     where d.unidade = r.v_unidade and public.departamento_omie_valido(r.v_app, d.codigo_omie))
                  then 'departamento' end,
             case when r.v_app is not null and not exists (
                    select 1 from public.conta_corrente_omie_da_unidade d
                     where d.unidade = r.v_unidade and d.natureza = 'pagar' and public.conta_corrente_omie_valida(r.v_app, d.codigo_omie))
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

-- 5. Fechado ao navegador (ADR-0002).
revoke execute on function public.definir_conta_corrente_da_unidade(text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.prontidao_omie() from public, anon, authenticated;
revoke execute on function public.titulos_do_omie() from public, anon, authenticated;
grant execute on function public.definir_conta_corrente_da_unidade(text, text, uuid, text) to service_role;
grant execute on function public.prontidao_omie() to service_role;
grant execute on function public.titulos_do_omie() to service_role;
