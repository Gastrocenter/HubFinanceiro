-- Issue 57: a conta a pagar vai ao Omie com o Pix ou a conta bancária do cadastro do fornecedor no Omie, quando a conta de
-- pagamento da unidade é a Omie.CASH (pedido do usuário em 30/12/2026). O administrador só confirma com o token.
-- A aprovação guarda o md5 desses dados: se alguém trocar o Pix do fornecedor depois, a conta volta a esperar aprovação.

alter table public.omie_aprovacoes add column favorecido text;
comment on column public.omie_aprovacoes.favorecido is 'md5 do Pix ou da conta do fornecedor no Omie na hora da decisão; nulo sem esses dados.';

-- 1. O Pix (que vale primeiro) ou a conta de um cadastro do Omie. Titular vazio é o próprio cadastro.
create function public.favorecido_no_omie(p_app text, p_codigo text, p_integracao text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
           when x.pix <> '' then jsonb_build_object('forma', 'pix', 'chave', x.pix)
           when x.banco <> '' and x.agencia <> '' and x.conta <> '' and x.documento <> '' and x.nome <> ''
             then jsonb_build_object('forma', 'conta', 'banco', x.banco, 'agencia', x.agencia, 'conta', x.conta,
                                     'documento', x.documento, 'nome', x.nome) end
    from (select btrim(coalesce(b ->> 'cChavePix', '')) as pix, btrim(coalesce(b ->> 'codigo_banco', '')) as banco,
                 btrim(coalesce(b ->> 'agencia', '')) as agencia, btrim(coalesce(b ->> 'conta_corrente', '')) as conta,
                 coalesce(nullif(btrim(b ->> 'doc_titular'), ''), btrim(r.dados ->> 'cnpj_cpf'), '') as documento,
                 coalesce(nullif(btrim(b ->> 'nome_titular'), ''), btrim(r.dados ->> 'razao_social'), '') as nome
            from public.omie_registros r
            cross join lateral (select coalesce(r.dados -> 'dadosBancarios', '{}'::jsonb) as b) d
           where r.app = p_app and r.tipo = 'cliente' and not r.excluido
             and case when p_codigo is not null then r.codigo_omie = p_codigo else r.codigo_integracao = p_integracao end
           order by r.codigo_omie
           limit 1) x;
$$;

-- O mesmo, a partir do fornecedor da conta: o cadastro ligado ou o que o Hub criou. As chaves são as de titulos_do_omie.
create function public.favorecido_da_conta(p_app text, p_tipo text, p_nome text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when p_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')
              then public.favorecido_no_omie(p_app,
                     (select l.codigo_omie from public.cadastro_omie_ligado l
                       where l.app = p_app and l.tipo = p_tipo and l.nome = p_nome),
                     'HUB-' || upper(left(md5(p_tipo || '|' || p_nome), 24)))
              else public.favorecido_no_omie(p_app, null, 'HUB-PACIENTE-PARTICULAR') end;
$$;

-- A Omie.CASH é o banco 450.
create function public.conta_do_omie_cash(p_app text, p_codigo text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'conta_corrente' and r.codigo_omie = p_codigo and not r.excluido
                    and r.dados ->> 'codigo_banco' = '450');
$$;

-- 2. O que o envio põe no título: só o que foi aprovado, e só na Omie.CASH. Mudou entre a leitura da fila e aqui: recusa.
create function public.favorecido_do_titulo(p_chave text, p_app text, p_codigo text, p_integracao text, p_conta_corrente text,
                                            p_contas bigint[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ultima public.omie_aprovacoes;
  v_favorecido jsonb;
begin
  if not public.conta_do_omie_cash(p_app, p_conta_corrente) then return null; end if;
  -- Já paga no ProDoctor: vai só para constar, sem nada que convide a pagar de novo.
  if exists (select 1 from public.contas_pagar_receber c where c.id = any (p_contas) and c.situacao = 'PAGA') then return null; end if;
  select * into v_ultima from public.omie_aprovacoes a where a.chave = p_chave order by a.id desc limit 1;
  if v_ultima.decisao is distinct from 'aprovado' then return null; end if;
  v_favorecido := public.favorecido_no_omie(p_app, p_codigo, p_integracao);
  if v_ultima.favorecido is distinct from md5(v_favorecido::text) then
    raise exception 'O Pix ou a conta do fornecedor mudou no Omie depois da aprovação. Aprove de novo.';
  end if;
  return v_favorecido;
end;
$$;

-- 3. Os títulos: a aprovação só vale para o mesmo favorecido. Igual a 20261230230000, mais isso.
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
    select distinct on (a.chave) a.chave as v_chave, a.decisao as v_decisao, a.origem as v_origem,
           a.favorecido as v_favorecido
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
                   when d.v_decisao = 'aprovado'
                        and d.v_favorecido is distinct from md5(public.favorecido_no_omie(c.v_app, c.v_ligado, c.v_integracao)::text)
                     then array['sem_aprovacao']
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
                                 when d.v_decisao = 'aprovado'
                                      and d.v_favorecido is distinct from md5(public.favorecido_no_omie(r.v_app, r.v_ligado, r.v_integracao)::text)
                                   then array['sem_aprovacao']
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

-- 4. Aprovar grava o favorecido de agora. Igual a 20261222120000, mais isso.
create or replace function public.registrar_aprovacoes_omie(p_chaves text[], p_valores numeric[], p_decisao text, p_motivo text,
                                                            p_usuario uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  t record;
  v_ultima public.omie_aprovacoes;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_valor numeric;
  v_gravadas integer := 0;
  v_achadas integer := 0;
  v_acao text;
  v_favorecido text;
begin
  if p_decisao is null or p_decisao not in ('aprovado', 'devolvido') then raise exception 'decisão inválida: %', p_decisao; end if;
  if p_decisao = 'devolvido' and v_motivo is null then raise exception 'Escreva o motivo da devolução.'; end if;
  if p_decisao = 'aprovado' then v_motivo := null; end if;
  if coalesce(cardinality(p_chaves), 0) = 0 or cardinality(p_chaves) <> coalesce(cardinality(p_valores), 0) then
    raise exception 'Pedido inválido.';
  end if;
  if cardinality(p_chaves) > 200 then raise exception 'Aprove no máximo 200 de cada vez.'; end if;
  if (select count(distinct c) from unnest(p_chaves) c) <> cardinality(p_chaves) then raise exception 'Pedido inválido.'; end if;

  for t in select f.* from public.fila_do_omie(p_chaves) f loop
    v_achadas := v_achadas + 1;
    if not (t.tipo = 'repasse' or 'sem_aprovacao' = any (t.bloqueios) or 'devolvido' = any (t.bloqueios)
            or exists (select 1 from public.omie_aprovacoes a where a.chave = t.chave)) then
      raise exception 'Este título não passa por aprovação: %.', t.chave;
    end if;
    if p_decisao = 'aprovado' and exists (select 1 from public.contas_pagar_receber c
                                           where c.id = any (t.contas) and c.lancado_por = p_usuario) then
      raise exception 'Quem lançou a conta não pode aprová-la: outra pessoa aprova.';
    end if;
    v_valor := p_valores[array_position(p_chaves, t.chave)];
    if v_valor is distinct from t.valor then
      raise exception 'O valor mudou para R$ % desde que a tela abriu (%). Recarregue e confira.', t.valor, t.chave;
    end if;

    v_favorecido := md5(public.favorecido_no_omie(t.app, t.cliente_codigo_omie, t.cliente_integracao)::text);
    select * into v_ultima from public.omie_aprovacoes a where a.chave = t.chave order by a.id desc limit 1;
    continue when v_ultima.id is not null and v_ultima.decisao = p_decisao and v_ultima.origem = t.origem
                  and v_ultima.motivo is not distinct from v_motivo
                  and v_ultima.favorecido is not distinct from v_favorecido;

    insert into public.omie_aprovacoes (chave, decisao, origem, motivo, usuario_id, favorecido)
    values (t.chave, p_decisao, t.origem, v_motivo, p_usuario, v_favorecido);
    v_acao := case when t.tipo = 'repasse' then 'repasse_' else 'conta_' end
              || case p_decisao when 'aprovado' then case when t.tipo = 'repasse' then 'aprovado' else 'aprovada' end
                                else case when t.tipo = 'repasse' then 'devolvido' else 'devolvida' end end;
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_usuario, v_acao, 'omie_envios', t.chave,
            jsonb_build_object('chave', t.chave, 'app', t.app, 'valor', t.valor::text, 'vencimento', t.vencimento,
                               'mes', t.origem ->> 'mes', 'medico', t.origem ->> 'medico', 'contas', to_jsonb(t.contas),
                               'unidade', t.unidade, 'motivo', v_motivo));
    v_gravadas := v_gravadas + 1;
  end loop;

  if v_achadas <> cardinality(p_chaves) then
    raise exception 'Um dos títulos não está mais esperando envio ao Omie. Recarregue e confira.';
  end if;
  return v_gravadas;
end;
$$;

-- 5. A tabela de contas: a mesma regra, e se falta o Pix ou a conta. Igual a 20261221224839, mais isso.
drop function public.prontidao_omie_das_contas(bigint[]);
create function public.prontidao_omie_das_contas(p_ids bigint[])
returns table (id bigint, app text, fora boolean, faltas text[], envio text, chave text, valor numeric, aprovacao text,
               motivo text, decidido_por text, decidido_em timestamptz, sem_favorecido boolean)
language sql
stable
set search_path = ''
as $$
  with contas as materialized (
    select r.id as v_id, r.natureza as v_natureza, r.aberta as v_aberta,
           (r.categoria_slug = 'taxa-de-cartao' and r.unidade is not null) as v_taxa,
           -- A mesma chave e a mesma origem de titulos_do_omie, para a conta que vai sozinha num título.
           'PD-' || upper(c.empresa) || '-' || c.codigo_local || '-' || c.numero as v_chave,
           round(coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0), 2) as v_valor,
           r.data_vencimento as v_venc, r.unidade as v_unidade, r.natureza_do_plano as v_ndp, r.item as v_item,
           r.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome
      from public.contas_do_resultado('todas') r
      join public.contas_pagar_receber c on c.id = r.id
     where r.id = any (p_ids) and not r.fora
       -- O repasse lançado à mão não vai ao Omie (vira pendência), então não espera aprovação.
       and not exists (select 1 from public.repasses_lancados_a_mao() m where m.id = r.id and not m.aceita)
  ),
  aprovacoes as (
    select k.v_id, k.v_chave, k.v_valor, d.decisao as v_decisao, d.motivo as v_motivo, d.usuario_id as v_usuario,
           d.decidido_em as v_em,
           d.origem = public.origem_da_conta_no_omie(k.v_venc, k.v_valor, array[k.v_id], k.v_unidade, k.v_ndp, k.v_item,
                                                     false, k.v_tipo, k.v_nome)
             and (d.decisao is distinct from 'aprovado' or d.favorecido is not distinct from md5(f.favorecido::text)) as v_vale,
           f.favorecido is null and exists (
             select 1 from public.conta_corrente_omie_da_unidade cc
              where cc.unidade = k.v_unidade and cc.natureza = 'pagar'
                and public.conta_do_omie_cash(public.app_da_unidade(cc.unidade), cc.codigo_omie)) as v_sem_favorecido
      from contas k
      left join lateral (select public.favorecido_da_conta(public.app_da_unidade(k.v_unidade), k.v_tipo, k.v_nome) as favorecido) f on true
      left join lateral (select a.decisao, a.motivo, a.usuario_id, a.decidido_em, a.origem, a.favorecido from public.omie_aprovacoes a
                          where a.chave = k.v_chave order by a.id desc limit 1) d on true
     where public.conta_pede_aprovacao(k.v_natureza, k.v_taxa, k.v_aberta)
  )
  select p.id, p.app, p.fora, p.faltas,
         (select e.estado from public.omie_envio_contas ec join public.omie_envios e on e.id = ec.envio_id
           where ec.conta_id = p.id
           order by (e.estado = 'enviado') desc, e.atualizado_em desc limit 1),
         a.v_chave, a.v_valor,
         case when a.v_id is null then null
              when a.v_decisao is null or not a.v_vale then 'esperando'
              when a.v_decisao = 'devolvido' then 'devolvida'
              else 'aprovada' end,
         case when a.v_vale then a.v_motivo end,
         case when a.v_vale then a.v_usuario::text end,
         case when a.v_vale then a.v_em end,
         coalesce(a.v_sem_favorecido, false)
    from public.prontidao_omie() p
    left join aprovacoes a on a.v_id = p.id
   where p.id = any (p_ids);
$$;

-- 6. As aprovações que já valem continuam valendo com os dados de agora.
update public.omie_aprovacoes a
   set favorecido = md5(public.favorecido_no_omie(f.app, f.cliente_codigo_omie, f.cliente_integracao)::text)
  from public.fila_do_omie() f
 where f.chave = a.chave and a.decisao = 'aprovado' and a.origem = f.origem
   and a.id = (select max(x.id) from public.omie_aprovacoes x where x.chave = a.chave);

-- 7. Fechado ao navegador (ADR-0002).
revoke execute on function public.favorecido_no_omie(text, text, text) from public, anon, authenticated;
grant execute on function public.favorecido_no_omie(text, text, text) to service_role;
revoke execute on function public.favorecido_da_conta(text, text, text) from public, anon, authenticated;
grant execute on function public.favorecido_da_conta(text, text, text) to service_role;
revoke execute on function public.conta_do_omie_cash(text, text) from public, anon, authenticated;
grant execute on function public.conta_do_omie_cash(text, text) to service_role;
revoke execute on function public.favorecido_do_titulo(text, text, text, text, text, bigint[]) from public, anon, authenticated;
grant execute on function public.favorecido_do_titulo(text, text, text, text, text, bigint[]) to service_role;
revoke execute on function public.titulos_do_omie() from public, anon, authenticated;
grant execute on function public.titulos_do_omie() to service_role;
revoke execute on function public.registrar_aprovacoes_omie(text[], numeric[], text, text, uuid) from public, anon, authenticated;
grant execute on function public.registrar_aprovacoes_omie(text[], numeric[], text, text, uuid) to service_role;
revoke execute on function public.prontidao_omie_das_contas(bigint[]) from public, anon, authenticated;
grant execute on function public.prontidao_omie_das_contas(bigint[]) to service_role;
