-- Issue 44: o repasse usa o `valorRepassado` do ProDoctor, e não o `valorRepassadoMedico`.
-- Na Unimed (todos os convênios dela) o honorário é pago direto ao médico, e ele deve à clínica a parte dela: o
-- `valorRepassado` vem negativo, igual a menos o `valorRepassadoClinica`. Nos outros convênios os dois campos são iguais
-- (conferido nas 15.437 linhas do Hub em 14/12/2026; nenhuma sem `valorRepassado`).
-- As funções são iguais às versões anteriores, só com a coluna trocada. `resumo_do_convenio` continua com
-- `valor_repassado_medico` de propósito: a margem do convênio tira da produção a parte do médico, receba ele de quem for.

-- 1. Os títulos já gravados, refeitos com as mesmas regras de `montarTitulos`: soma exata, arredondada uma vez.
update public.titulos_repasse t
   set total_exato = s.total, total_centavos = (round(s.total, 2) * 100)::bigint, atualizado_em = now()
  from (select r.empresa, r.numero_repasse, r.nome_profissional_origem, sum(r.valor_repassado) as total
          from public.repasses r
         where r.visto_na_ultima_sync
         group by r.empresa, r.numero_repasse, r.nome_profissional_origem
        having count(*) = count(r.valor_repassado)) s
 where t.ativo and s.empresa = t.empresa and s.numero_repasse = t.numero_repasse
   and s.nome_profissional_origem = t.nome_profissional_origem and t.total_exato is distinct from s.total;

-- 2. O resumo do mês (tela de repasses, painel, médicos).
create or replace function public.resumo_repasses(p_mes text, p_aba text default 'todas'::text)
returns table(agrupamento text, numero_repasse text, data_repasse date, profissional_id bigint, nome text, eh_medico boolean, titulos bigint, linhas bigint, total_exato text, total_centavos text)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with parciais as (
    -- A parte de cada título em cada unidade do convênio.
    select t.id as titulo_id, c.unidade, count(*) as linhas, sum(r.valor_repassado) as total_exato,
           (round(sum(r.valor_repassado), 2) * 100)::bigint as total_centavos
      from public.titulos_repasse t
      join public.repasses r on r.empresa = t.empresa and r.numero_repasse = t.numero_repasse
                            and r.nome_profissional_origem = t.nome_profissional_origem and r.visto_na_ultima_sync
      left join public.convenios c on c.id = r.convenio_id
     where t.mes = p_mes and t.ativo
     group by t.id, c.unidade
  ),
  titulos as (
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, t.linhas::bigint as linhas,
           t.total_exato, t.total_centavos
      from public.titulos_repasse t
     where t.mes = p_mes and t.ativo and p_aba = 'todas'
    union all
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, pc.linhas, pc.total_exato,
           pc.total_centavos
      from parciais pc join public.titulos_repasse t on t.id = pc.titulo_id
     where p_aba <> 'todas' and public.convenio_na_aba(pc.unidade, p_aba)
  ),
  base as (
    select t.*, p.nome as nome_cadastro, p.eh_medico,
           coalesce('id:' || t.profissional_id, 'nome:' || t.nome_profissional_origem) as grupo
      from titulos t left join public.profissionais p on p.id = t.profissional_id
  )
  select x.agrupamento, x.numero_repasse, x.data_repasse, x.profissional_id, x.nome, x.eh_medico, x.titulos, x.linhas,
         x.total_exato::text, x.total_centavos::text
    from (
      select 'total' as agrupamento, null::text as numero_repasse, null::date as data_repasse, null::bigint as profissional_id,
             'Total' as nome, null::boolean as eh_medico, count(*) as titulos, coalesce(sum(b.linhas), 0)::bigint as linhas,
             coalesce(sum(b.total_exato), 0) as total_exato, coalesce(sum(b.total_centavos), 0) as total_centavos
        from base b
      union all
      select 'unidade', null, null, null,
             case pc.unidade when 'stella' then 'Stella Central' when 'sabin' then 'Sabin' else 'Sem unidade' end,
             null, count(*), sum(pc.linhas)::bigint, sum(pc.total_exato), sum(pc.total_centavos)
        from parciais pc
       where p_aba = 'todas'
       group by pc.unidade
      union all
      select 'profissional', null, null, max(b.profissional_id), coalesce(max(b.nome_cadastro), max(b.nome_profissional_origem)),
             bool_and(b.eh_medico), count(*), sum(b.linhas)::bigint, sum(b.total_exato), sum(b.total_centavos)
        from base b group by b.grupo
      union all
      select 'titulo', b.numero_repasse, b.data_repasse, b.profissional_id, coalesce(b.nome_cadastro, b.nome_profissional_origem),
             b.eh_medico, 1, b.linhas, b.total_exato, b.total_centavos
        from base b
    ) x
   order by x.total_centavos desc, x.total_exato desc, x.data_repasse, x.numero_repasse, x.nome;
end;
$function$;

-- 3. O demonstrativo do profissional.
create or replace function public.demonstrativo_de_repasse(p_mes text, p_aba text, p_profissional_id bigint,
                                                p_nome_origem text default null)
returns table (numero_repasse text, data_repasse date, data date, procedimento text, convenio text, funcao text,
               base_bruta text, imposto text, valor_repassado text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  select t.numero_repasse, t.data_repasse, rp.data,
         coalesce(nullif(btrim(rp.descricao_procedimento), ''), rp.codigo_procedimento, '—'),
         coalesce(c.nome, nullif(btrim(rp.nome_convenio_origem), ''), 'Sem convênio'), rp.funcao_repasse,
         coalesce(rp.base_calculo_bruto, 0)::text, coalesce(rp.valor_imposto, 0)::text,
         coalesce(rp.valor_repassado, 0)::text
    from public.titulos_repasse t
    join public.repasses rp on rp.empresa = t.empresa and rp.numero_repasse = t.numero_repasse
                           and rp.nome_profissional_origem = t.nome_profissional_origem and rp.visto_na_ultima_sync
    left join public.convenios c on c.id = rp.convenio_id
   where t.mes = p_mes and t.ativo
     and (case when p_profissional_id is not null then t.profissional_id = p_profissional_id
               else t.profissional_id is null and t.nome_profissional_origem = p_nome_origem end)
     and (p_aba = 'todas' or public.convenio_na_aba(c.unidade, p_aba))
   order by t.data_repasse, t.numero_repasse, rp.data, rp.id;
end;
$$;

-- 4. A conferência do job contra o bruto.
create or replace function public.conferir_repasse_do_job(p_job_id bigint)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with job as (
    select id, empresa,
           substring(corpo -> 'periodo' ->> 'dataInicial' from 7 for 4) || '-' ||
           substring(corpo -> 'periodo' ->> 'dataInicial' from 4 for 2) as mes
      from public.sync_jobs where id = p_job_id
  ),
  bruto as (
    select distinct on (l ->> 'codigoLocalProDoctor', l ->> 'conta', l ->> 'linha', l ->> 'numeroRepasse') l
      from public.prodoctor_payload_bruto p
      join job on job.id = p.job_id
      cross join lateral jsonb_array_elements(p.payload -> 'payload' -> 'exportacao' -> 'registros') as l
     where left(l ->> 'dataRepasse', 7) = job.mes
     order by l ->> 'codigoLocalProDoctor', l ->> 'conta', l ->> 'linha', l ->> 'numeroRepasse', p.pagina desc
  ),
  hub as (
    select r.* from public.repasses r join job on r.empresa = job.empresa and r.mes = job.mes where r.visto_na_ultima_sync
  ),
  titulos as (
    select t.* from public.titulos_repasse t join job on t.empresa = job.empresa and t.mes = job.mes where t.ativo
  )
  select jsonb_build_object(
    'mes', (select mes from job),
    'linhas_bruto', (select count(*) from bruto),
    'linhas_hub', (select count(*) from hub),
    'total_bruto', (select coalesce(sum(replace(l ->> 'valorRepassado', ',', '.')::numeric), 0)::text
                      from bruto where coalesce(l ->> 'valorRepassado', '') <> ''),
    'total_hub', (select coalesce(sum(valor_repassado), 0)::text from hub),
    'titulos_bruto', (select count(distinct (l ->> 'numeroRepasse', l ->> 'nomeUsuario')) from bruto),
    'titulos_hub', (select count(*) from titulos),
    'total_titulos', (select coalesce(sum(total_exato), 0)::text from titulos)
  );
$$;

-- 5. Os títulos do Omie: o lote com desconto fica negativo e já é bloqueado pelo motivo 'valor'. A origem do repasse
--    ganha o nome do médico (issue 46), e o documento pode ser CPF (issue 47).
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
  -- Repasses: a parte exata de cada título de repasse em cada unidade do convênio.
  partes as materialized (
    select t.id as v_titulo, t.numero_repasse as v_lote, t.data_repasse as v_venc, t.profissional_id as v_prof,
           t.nome_profissional_origem as v_nome_origem, c.unidade as v_unidade, sum(r.valor_repassado) as v_exato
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
    select p.*, m.nome as v_medico, coalesce(m.cnpj, m.cpf) as v_documento, m.cpf as v_cpf, nullif(btrim(m.razao_social), '') as v_razao,
           'HUB-MEDICO-' || coalesce(p.v_prof::text, 'X') as v_integracao,
           (select r.codigo_omie from public.omie_registros r
             where r.app = p.v_app and r.tipo = 'cliente' and not r.excluido and coalesce(m.cnpj, m.cpf) is not null
               and regexp_replace(upper(coalesce(r.dados ->> 'cnpj_cpf', '')), '[^0-9A-Z]', '', 'g') = coalesce(m.cnpj, m.cpf)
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
             'item', 'pagar:' || public.item_do_repasse(), 'repasse', r.v_titulo, 'lote', r.v_lote,
             -- Vários médicos recebem pelo mesmo CNPJ (EquipeDoc): o título diz de quem é o repasse (issue 46).
             'medico', coalesce(r.v_medico, r.v_nome_origem),
             'cliente', 'Médico|' || coalesce(case when r.v_documento is not null then r.v_razao end, r.v_medico, r.v_nome_origem)
                        || coalesce(' (' || coalesce(public.cpf_mascarado(r.v_cpf), r.v_documento) || ')', '')) as v_origem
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
