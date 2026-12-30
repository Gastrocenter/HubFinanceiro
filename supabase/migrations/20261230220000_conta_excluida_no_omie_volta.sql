-- Issue 57: a conta enviada que alguém exclui no Omie volta a poder ser enviada pelo Hub (pedido do usuário em 30/12/2026,
-- para apagar os envios de teste). A conta a pagar que tinha aprovação volta devolvida, e alguém aprova de novo. A que não
-- passa por aprovação (taxa de cartão, a receber) volta com o botão de enviar, e o automático não a reenvia.

alter table public.omie_envios add column excluido_em timestamptz;

-- 1. Solta os títulos enviados que não existem mais no Omie. O registro do envio e a auditoria ficam.
create function public.soltar_excluidos_do_omie()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  e public.omie_envios;
  v_ultima public.omie_aprovacoes;
  v_soltos integer := 0;
begin
  for e in select x.* from public.omie_envios x
            where x.estado = 'enviado'
              and exists (select 1 from public.omie_registros r
                           where r.app = x.app and r.tipo = 'conta_' || x.natureza and r.codigo_omie = x.codigo_omie and r.excluido)
            order by x.id for update
  loop
    update public.omie_envios
       set estado = 'pendente', excluido_em = now(), ultimo_erro = null, atualizado_em = now()
     where id = e.id;
    select * into v_ultima from public.omie_aprovacoes a where a.chave = e.chave order by a.id desc limit 1;
    if v_ultima.decisao = 'aprovado' then
      insert into public.omie_aprovacoes (chave, decisao, origem, motivo)
      values (e.chave, 'devolvido', v_ultima.origem,
              'Excluída no Omie em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || '. Aprove de novo para reenviar.');
    end if;
    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('titulo_excluido_no_omie', 'omie_envios', e.chave,
            jsonb_build_object('chave', e.chave, 'app', e.app, 'natureza', e.natureza, 'codigo_omie', e.codigo_omie, 'origem', e.origem));
    v_soltos := v_soltos + 1;
  end loop;
  return v_soltos;
end;
$$;

-- 2. A conferência solta os excluídos antes de comparar. Igual a 20261218172222, mais essa linha.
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
  perform public.soltar_excluidos_do_omie();

  with mudados as materialized (
    select t.* from public.titulos_do_omie() t where t.situacao in ('mudou', 'mudou_com_baixa')
  ),
  devidas as materialized (
    select 'titulo_do_omie_mudou_com_baixa' as tipo, t.app as empresa, t.chave as referencia,
           'Título do Omie com baixa mudou no ProDoctor' as descricao,
           jsonb_build_object('chave', t.chave, 'app', t.app, 'natureza', t.natureza, 'codigo_omie', t.codigo_omie,
                              'antes', t.enviado, 'depois', t.origem) as detalhes
      from mudados t where t.situacao = 'mudou_com_baixa'
    union all
    -- Issue 51: enviado e sem baixa, mudou no ProDoctor. Fecha sozinha quando o título é reenviado ou cancelado.
    select 'titulo_do_omie_mudou', t.app, t.chave, 'Título enviado ao Omie mudou no ProDoctor',
           jsonb_build_object('chave', t.chave, 'app', t.app, 'natureza', t.natureza, 'codigo_omie', t.codigo_omie,
                              'contas', to_jsonb(t.contas), 'antes', t.enviado, 'depois', t.origem)
      from mudados t where t.situacao = 'mudou'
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
                                       when 'titulo_do_omie_mudou' then 'O título foi reenviado ou cancelado no Omie.'
                                       else 'A baixa não está mais divergente.' end
     where p.tipo in ('titulo_do_omie_mudou_com_baixa', 'titulo_do_omie_mudou', 'repasse_lancado_a_mao', 'paga_no_prodoctor_aberta_no_omie',
                      'baixada_no_omie_aberta_no_prodoctor', 'valor_baixado_diferente', 'titulo_excluido_no_omie')
       and p.estado = 'aberta'
       and not exists (select 1 from devidas d where d.tipo = p.tipo and d.empresa = p.empresa and d.referencia = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 3. O automático não reenvia o que alguém excluiu. Igual a 20261230200000, mais essa condição.
create or replace function public.prontos_para_o_automatico()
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
       -- Excluída no Omie por alguém: só volta sozinha se foi aprovada de novo depois disso.
       and not exists (select 1 from public.omie_envios e
                        where e.chave = t.chave and e.excluido_em is not null
                          and not exists (select 1 from public.omie_aprovacoes d
                                           where d.chave = e.chave and d.decisao = 'aprovado' and d.decidido_em > e.excluido_em))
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

-- 4. Fechado ao navegador (ADR-0002).
revoke execute on function public.soltar_excluidos_do_omie() from public, anon, authenticated;
grant execute on function public.soltar_excluidos_do_omie() to service_role;
