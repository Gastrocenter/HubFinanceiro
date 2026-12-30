-- Issue 57, segunda entrega (ADR-0010, caminho escolhido em 30/12/2026): a conta a pagar aprovada no Hub vai sozinha ao
-- Omie, com uma chave por app que nasce desligada. E a conta conta como paga com a baixa do Omie ou a do ProDoctor.

-- 1. A chave do automático a pagar.
alter table public.omie_apps add column envio_automatico_pagar boolean not null default false;

-- 2. O que o automático mandaria agora, com a chave ligada ou não: a fila e a confirmação da tela leem daqui.
--    A pagar: a conta em aberto, que sem bloqueio está aprovada. A que já foi paga no ProDoctor não vai sozinha: chegaria
--    ao Omie em aberto e poderia ser paga de novo. A taxa de cartão não pede aprovação, mas espera a venda: só vai quando
--    toda conta do título tem a venda ligada (`conta_pagar_receber_pai`) e recebida. Repasse não entra.
create function public.prontos_para_o_automatico()
returns table (chave text, app text, natureza text, origem jsonb)
language sql
stable
set search_path = ''
as $$
  with fila as materialized (
    select t.chave, t.app, t.natureza, t.tipo, t.contas, t.origem
      from public.fila_do_omie() t
     where t.tipo in ('conta', 'taxa_de_cartao') and t.situacao in ('nova', 'erro') and cardinality(t.bloqueios) = 0
       and (t.natureza = 'pagar' or t.tipo = 'conta')
  ),
  resultado as materialized (
    select r.id, r.aberta from public.contas_do_resultado('todas') r
  )
  select f.chave, f.app, f.natureza, f.origem
    from fila f
   where f.natureza = 'receber'
      or (cardinality(f.contas) > 0
          and not exists (
            select 1
              from unnest(f.contas) as x (id)
              left join resultado r on r.id = x.id
             where case when f.tipo = 'conta' then r.aberta is distinct from true
                        else not exists (
                          select 1
                            from public.contas_pagar_receber c
                            join public.contas_pagar_receber v
                              on v.empresa = c.empresa and v.codigo_local = c.codigo_local
                             and v.numero = c.conta_pagar_receber_pai and v.natureza_da_conta = 'receber'
                             and v.visto_na_ultima_sync
                            join resultado rv on rv.id = v.id and not rv.aberta
                           where c.id = x.id) end));
$$;

create or replace function public.enfileirar_envio_automatico()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_novos integer;
begin
  if not exists (select 1 from public.omie_apps a
                  where a.envio_ligado and (a.envio_automatico_receber or a.envio_automatico_pagar)) then
    return 0;
  end if;
  -- Espera a sincronização das contas do ProDoctor terminar.
  if exists (select 1 from public.sync_jobs j
              where j.rota = '/api/v1/Exportacoes/ContasPagarReceber' and j.estado in ('pendente', 'executando')) then
    return 0;
  end if;

  insert into public.omie_fila_de_envio as f (chave, app, natureza, origem, automatico)
  select t.chave, t.app, t.natureza, t.origem, true
    from public.prontos_para_o_automatico() t
    join public.omie_apps a on a.codigo = t.app and a.envio_ligado
     and case t.natureza when 'pagar' then a.envio_automatico_pagar else a.envio_automatico_receber end
  on conflict (chave) do update
     set app = excluded.app, natureza = excluded.natureza, origem = excluded.origem, automatico = true, pedido_por = null,
         estado = 'pendente', tentativas = 0, motivo = null, posse_ate = null, disponivel_em = now(), atualizado_em = now()
   where f.estado not in ('pendente', 'executando')
     and not (f.estado = 'falhou' and f.origem = excluded.origem);
  get diagnostics v_novos = row_count;
  return v_novos;
end;
$$;

-- 3. Ligar e desligar, agora por natureza. Sem `p_natureza` vale "receber", como antes.
drop function public.definir_envio_automatico(text, boolean, uuid);
create function public.definir_envio_automatico(p_app text, p_ligado boolean, p_usuario uuid, p_natureza text default 'receber')
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  a public.omie_apps;
begin
  if p_ligado is null then raise exception 'Diga se o automático fica ligado ou desligado.'; end if;
  if p_natureza is null or p_natureza not in ('pagar', 'receber') then raise exception 'Pedido inválido.'; end if;
  select * into a from public.omie_apps o where o.codigo = p_app for update;
  if not found then raise exception 'App do Omie inexistente: %.', coalesce(p_app, 'null'); end if;
  if (case p_natureza when 'pagar' then a.envio_automatico_pagar else a.envio_automatico_receber end) = p_ligado then
    return false;
  end if;
  if p_ligado and not a.envio_ligado then raise exception 'Ligue primeiro o envio deste app.'; end if;
  -- Sem o corte, a conta já recebida no ProDoctor não entra na fila, e o Omie ficaria incompleto.
  if p_ligado and a.data_de_corte is null then raise exception 'Defina primeiro a data de corte deste app.'; end if;

  if p_natureza = 'pagar' then
    update public.omie_apps set envio_automatico_pagar = p_ligado where codigo = p_app;
  else
    update public.omie_apps set envio_automatico_receber = p_ligado where codigo = p_app;
  end if;
  if not p_ligado then
    update public.omie_fila_de_envio
       set estado = 'descartado', motivo = 'O envio automático foi desligado.', atualizado_em = now()
     where app = p_app and natureza = p_natureza and automatico and estado = 'pendente';
  end if;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, case when p_ligado then 'envio_automatico_ligado' else 'envio_automatico_desligado' end, 'omie_apps', p_app,
          jsonb_build_object('app', p_app, 'natureza', p_natureza));
  return true;
end;
$$;

-- 4. Pago em qualquer um dos dois (30/12/2026): a conta enviada ao Omie é paga com a baixa do Omie ou com a do ProDoctor.
--    Com as duas, valem a data e o valor do Omie. Vale para todo título enviado, também antes da data de corte. Igual a
--    20261209032611_baixa_do_omie.sql, mais `baixada_no_omie`, que as divergências usam.
drop function public.baixas_do_omie_das_contas();
create function public.baixas_do_omie_das_contas()
returns table (conta_id bigint, empresa text, chave_da_conta text, app text, chave text, codigo_omie text, natureza text,
               valor_da_conta numeric, efetivada_no_prodoctor boolean, data_no_prodoctor date, excluido_no_omie boolean,
               valor_do_titulo numeric, valor_pago_do_titulo numeric, efetivada boolean, data_efetivacao date,
               valor_efetivado numeric, baixada_no_omie boolean)
language sql
stable
set search_path = ''
as $$
  with contas as (
    select e.id as envio_id, e.app, e.chave, e.codigo_omie, e.natureza, c.id as conta_id, c.empresa,
           'PD-' || upper(c.empresa) || '-' || c.codigo_local || '-' || c.numero as chave_da_conta,
           coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) as valor_da_conta,
           c.situacao in ('PAGA', 'RECEBIDA') as pd_efetivada, c.data_efetivacao as pd_data,
           coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0) as pd_valor
      from public.omie_envios e
      join public.omie_envio_contas ec on ec.envio_id = e.id
      join public.contas_pagar_receber c on c.id = ec.conta_id
     where e.estado = 'enviado'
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
         p.pd_efetivada, p.pd_data, p.excluido, p.valor_do_titulo, p.valor_pago,
         p.paga or p.pd_efetivada,
         case when p.paga then p.data_baixa when p.pd_efetivada then p.pd_data end,
         case when p.paga and p.ordem = 1 then p.parte + (p.valor_pago - sum(p.parte) over (partition by p.envio_id))
              when p.paga then p.parte
              when p.pd_efetivada then p.pd_valor
              else 0 end,
         p.paga
    from partes p;
$$;

-- 5. As divergências continuam comparando os dois sistemas: igual, com `baixada_no_omie` no lugar de `efetivada`.
create or replace function public.divergencias_de_baixa()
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
    from b where b.efetivada_no_prodoctor and not b.baixada_no_omie and not b.excluido_no_omie
  union all
  select 'baixada_no_omie_aberta_no_prodoctor', b.empresa, b.chave_da_conta, 'Baixada no Omie, em aberto no ProDoctor',
         jsonb_build_object('conta_id', b.conta_id, 'chave', b.chave, 'app', b.app, 'natureza', b.natureza,
                            'data_baixa', b.data_efetivacao, 'valor', b.valor_efetivado,
                            'assinatura', b.data_efetivacao::text || ':' || b.valor_efetivado::text)
    from b where b.baixada_no_omie and not b.efetivada_no_prodoctor
  union all
  select distinct on (b.chave) 'valor_baixado_diferente', b.app, b.chave, 'Valor baixado no Omie diferente do valor da conta',
         jsonb_build_object('chave', b.chave, 'app', b.app, 'natureza', b.natureza, 'valor_pago', b.valor_pago_do_titulo,
                            'valor', b.valor_do_titulo,
                            'assinatura', b.valor_pago_do_titulo::text || '/' || b.valor_do_titulo::text)
    from b where b.baixada_no_omie and b.valor_pago_do_titulo <> b.valor_do_titulo
  union all
  select 'titulo_excluido_no_omie', e.app, e.chave, 'Título enviado excluído no Omie',
         jsonb_build_object('chave', e.chave, 'app', e.app, 'natureza', e.natureza, 'codigo_omie', e.codigo_omie,
                            'assinatura', e.codigo_omie)
    from public.omie_envios e
    join public.omie_registros r on r.app = e.app and r.tipo = 'conta_' || e.natureza and r.codigo_omie = e.codigo_omie
   where e.estado = 'enviado' and r.excluido;
$$;

-- 6. Fechado ao navegador (ADR-0002).
revoke execute on function public.prontos_para_o_automatico() from public, anon, authenticated;
revoke execute on function public.definir_envio_automatico(text, boolean, uuid, text) from public, anon, authenticated;
revoke execute on function public.baixas_do_omie_das_contas() from public, anon, authenticated;
grant execute on function public.prontos_para_o_automatico() to service_role;
grant execute on function public.definir_envio_automatico(text, boolean, uuid, text) to service_role;
grant execute on function public.baixas_do_omie_das_contas() to service_role;
