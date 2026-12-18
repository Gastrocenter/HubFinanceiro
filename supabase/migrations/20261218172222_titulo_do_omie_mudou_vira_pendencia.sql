-- Issue 51: a fila /omie saiu. O título enviado que mudou no ProDoctor (sem baixa) vira pendência na Conferência, com o
-- antes e o depois, em vez de ficar só na fila. Fecha sozinha quando o título é reenviado ou cancelado.
-- conferir_envios_do_omie: igual à versão de 20261209032611_baixa_do_omie.sql, mais o tipo 'titulo_do_omie_mudou'. Lê
-- titulos_do_omie() uma vez só para os dois tipos de "mudou".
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

revoke execute on function public.conferir_envios_do_omie() from public, anon, authenticated;
grant execute on function public.conferir_envios_do_omie() to service_role;
