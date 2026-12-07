-- Issue 26, ADR-0005: a origem guardada em `omie_envios.origem` não pode levar nome de paciente. A versão de
-- 20261204154019 gravava `tipo|nome` do ProDoctor também para particular; aqui o particular fica só como
-- 'Paciente particular', sem nome nem CPF. O resto da função é idêntico ao aplicado em 20261204154019.
create or replace function public.titulos_do_omie()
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
             -- Particular nunca entra com nome aqui (ADR-0005).
             'cliente', case when t.v_taxa then 'Operadora de cartão'
                             when t.v_tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')
                               then coalesce(t.v_tipo, '') || '|' || coalesce(t.v_nome, '')
                             else 'Paciente particular' end) as v_origem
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
