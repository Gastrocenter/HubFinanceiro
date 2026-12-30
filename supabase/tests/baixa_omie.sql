-- Issue 28: a baixa do Omie vira o realizado a partir da data de corte. Roda numa transação que termina em TESTE_OK
-- (tudo volta).
do $$
declare
  v_a record;   -- conta paga no ProDoctor, num título só
  v_b record;   -- duas contas em aberto no ProDoctor, num título agrupado
  v_c record;
  v_corte date;
  v_baixa date;
  v_mes text;
  v_antes jsonb;
  v_depois jsonb;
  v_n integer;
  v_soma numeric;
  v_aud integer;
  v_pend bigint;
  v_r record;
  v_pago_a numeric;
  v_pago_bc numeric;
begin
  -- Data de corte: só dia 1, auditada, não regrava igual.
  update public.omie_apps set data_de_corte = null;
  begin
    perform public.definir_data_de_corte('stella', '2026-11-02', null);
    raise exception 'aceitou corte fora do dia 1';
  exception when raise_exception then
    if sqlerrm not like '%primeiro dia%' then raise; end if;
  end;

  -- Três contas a pagar da Stella que entram no resultado: uma paga e duas em aberto no ProDoctor.
  select c.* into v_a from public.contas_do_resultado('stella') c
   where c.natureza = 'pagar' and c.efetivada and not c.fora and c.data_vencimento is not null
     -- Paga no mês do vencimento ou depois: paga antes do corte, sairia de um mês anterior (a regra é pelo vencimento).
     and c.data_efetivacao >= date_trunc('month', c.data_vencimento)
   order by c.id limit 1;
  select c.* into v_b from public.contas_do_resultado('stella') c
   where c.natureza = 'pagar' and c.aberta and not c.fora and c.data_vencimento >= v_a.data_vencimento order by c.id limit 1;
  select c.* into v_c from public.contas_do_resultado('stella') c
   where c.natureza = 'pagar' and c.aberta and not c.fora and c.data_vencimento >= v_a.data_vencimento and c.id <> v_b.id
   order by c.id limit 1;
  if v_a.id is null or v_b.id is null or v_c.id is null then raise exception 'sem contas para testar'; end if;

  v_corte := date_trunc('month', v_a.data_vencimento)::date;
  v_baixa := (v_corte + interval '40 days')::date;
  v_mes := to_char(v_baixa, 'YYYY-MM');
  -- O Omie baixa em centavos; o ProDoctor guarda mais casas.
  v_pago_a := round(v_a.valor, 2);
  v_pago_bc := round(v_b.valor + v_c.valor, 2) - 0.01;
  -- O realizado antes do corte, para ver que não muda.
  select jsonb_agg(r order by r.mes, r.natureza) into v_antes
    from public.realizado_por_mes('stella', '2000-01', to_char(v_corte - 1, 'YYYY-MM')) r;

  -- Títulos enviados: A sozinha, B e C num título agrupado.
  insert into public.omie_envios (chave, app, natureza, tipo, estado, codigo_omie, origem)
  values ('PD-TESTE28-1', 'stella', 'pagar', 'conta', 'enviado', '928001', '{}'),
         ('PD-TESTE28-2', 'stella', 'pagar', 'taxa_de_cartao', 'enviado', '928002', '{}');
  insert into public.omie_envio_contas (envio_id, conta_id)
  select e.id, x.conta from public.omie_envios e,
         (values ('PD-TESTE28-1', v_a.id), ('PD-TESTE28-2', v_b.id), ('PD-TESTE28-2', v_c.id)) x(chave, conta)
   where e.chave = x.chave;

  -- Pago em qualquer um dos dois (30/12/2026): sem baixa no Omie, vale a do ProDoctor, com ou sem data de corte.
  select o.* into v_r from public.baixas_do_omie_das_contas() o where o.conta_id = v_a.id;
  if not v_r.efetivada or v_r.baixada_no_omie or v_r.data_efetivacao is distinct from v_a.data_efetivacao then
    raise exception 'a baixa do ProDoctor não valeu';
  end if;

  select count(*) into v_aud from public.auditoria where acao = 'data_de_corte_do_omie_alterada';
  if not public.definir_data_de_corte('stella', v_corte, null) then raise exception 'não gravou o corte'; end if;
  if public.definir_data_de_corte('stella', v_corte, null) then raise exception 'regravou o mesmo corte'; end if;
  if (select count(*) from public.auditoria where acao = 'data_de_corte_do_omie_alterada') <> v_aud + 1 then
    raise exception 'auditoria do corte errada';
  end if;

  -- Sem baixa no Omie: a conta paga no ProDoctor continua paga, com o mesmo valor, e vira pendência.
  select c.* into v_r from public.contas_do_resultado('stella') c where c.id = v_a.id;
  if v_r.aberta or not v_r.efetivada or v_r.valor is distinct from v_a.valor then raise exception 'conta paga no ProDoctor deixou de estar paga'; end if;
  if not (select l.baixa_pelo_omie from public.listar_contas('pagar', 'stella', v_a.data_vencimento, v_a.data_vencimento,
                                                              'vencimento', '{}', '{}', null) l where l.id = v_a.id) then
    raise exception 'tela de contas não mostra a baixa pelo Omie';
  end if;
  perform public.conferir_envios_do_omie();
  if not exists (select 1 from public.pendencias where tipo = 'paga_no_prodoctor_aberta_no_omie' and estado = 'aberta'
                                                   and detalhes ->> 'conta_id' = v_a.id::text) then
    raise exception 'paga no ProDoctor e aberta no Omie não virou pendência';
  end if;

  -- Baixas no Omie: A pelo valor da conta; o agrupado com um centavo a menos.
  perform public.gravar_baixas_do_omie('stella', null, jsonb_build_array(
    jsonb_build_object('natureza', 'pagar', 'codigo_titulo', '928001', 'liquidado', true, 'valor_pago', v_pago_a,
                       'valor_aberto', 0, 'data_baixa', v_baixa),
    jsonb_build_object('natureza', 'pagar', 'codigo_titulo', '928002', 'liquidado', true,
                       'valor_pago', v_pago_bc, 'valor_aberto', 0.01, 'data_baixa', v_baixa)));

  -- O realizado do mês da baixa, das contas enviadas, é a soma das baixas do Omie; as partes do agrupado somam o pago.
  select sum(c.valor) into v_soma from public.contas_do_resultado('stella') c
   where c.id in (v_a.id, v_b.id, v_c.id) and c.efetivada and to_char(c.data_efetivacao, 'YYYY-MM') = v_mes;
  if v_soma <> v_pago_a + v_pago_bc then raise exception 'realizado não é a soma das baixas: %', v_soma; end if;
  if exists (select 1 from public.baixas_do_omie_das_contas() o where o.baixada_no_omie and o.valor_efetivado <> round(o.valor_efetivado, 2)) then
    raise exception 'parte do agrupado com fração de centavo';
  end if;
  -- E entra no painel pelas funções de sempre (12 meses e categorias leem a mesma regra).
  select sum(r.total::numeric) into v_soma from public.realizado_por_categoria(v_mes, 'stella') r where r.natureza = 'pagar';
  if v_soma is null then raise exception 'baixa do Omie não chegou ao realizado por categoria'; end if;
  if not public.titulo_do_omie_com_baixa('stella', 'pagar', '928001') then raise exception 'título com baixa nos movimentos não conta como baixado'; end if;

  -- Meses antes do corte não mudam.
  select jsonb_agg(r order by r.mes, r.natureza) into v_depois
    from public.realizado_por_mes('stella', '2000-01', to_char(v_corte - 1, 'YYYY-MM')) r;
  if v_antes is distinct from v_depois then raise exception 'realizado antes do corte mudou'; end if;

  -- Divergências: uma pendência só por conta, e a do A fecha sozinha.
  perform public.conferir_envios_do_omie();
  perform public.conferir_envios_do_omie();
  if exists (select 1 from public.pendencias where tipo = 'paga_no_prodoctor_aberta_no_omie' and estado = 'aberta'
                                               and detalhes ->> 'conta_id' = v_a.id::text) then
    raise exception 'pendência da conta A não fechou com a baixa';
  end if;
  select count(*) into v_n from public.pendencias
   where tipo = 'baixada_no_omie_aberta_no_prodoctor' and estado = 'aberta' and detalhes ->> 'conta_id' in (v_b.id::text, v_c.id::text);
  if v_n <> 2 then raise exception 'baixada no Omie e aberta no ProDoctor: % (esperava 2)', v_n; end if;
  select count(*), min(id) into v_n, v_pend from public.pendencias
   where tipo = 'valor_baixado_diferente' and estado = 'aberta' and referencia = 'PD-TESTE28-2';
  if v_n <> 1 then raise exception 'valor baixado diferente: % (esperava 1)', v_n; end if;

  -- Resolvida à mão, não reabre com a mesma divergência; com outro valor, abre de novo.
  perform public.resolver_pendencia(v_pend, null, 'Conferido: desconto do banco');
  perform public.conferir_envios_do_omie();
  if exists (select 1 from public.pendencias where tipo = 'valor_baixado_diferente' and estado = 'aberta' and referencia = 'PD-TESTE28-2') then
    raise exception 'pendência resolvida à mão reabriu igual';
  end if;
  perform public.gravar_baixas_do_omie('stella', null, jsonb_build_array(
    jsonb_build_object('natureza', 'pagar', 'codigo_titulo', '928002', 'liquidado', true,
                       'valor_pago', v_pago_bc - 0.01, 'valor_aberto', 0.02, 'data_baixa', v_baixa - 5)));
  -- Leitura com uma baixa mais antiga não recua a data.
  if (select data_baixa from public.omie_baixas where codigo_titulo = '928002') <> v_baixa then raise exception 'data da baixa recuou'; end if;
  perform public.conferir_envios_do_omie();
  if not exists (select 1 from public.pendencias where tipo = 'valor_baixado_diferente' and estado = 'aberta' and referencia = 'PD-TESTE28-2') then
    raise exception 'divergência nova não reabriu';
  end if;

  -- Baixa cancelada no Omie: nada pago, sem data, e a conta volta a ficar em aberto.
  perform public.gravar_baixas_do_omie('stella', null, jsonb_build_array(
    jsonb_build_object('natureza', 'pagar', 'codigo_titulo', '928002', 'liquidado', false, 'valor_pago', 0,
                       'valor_aberto', v_pago_bc + 0.01, 'data_baixa', null)));
  if (select data_baixa from public.omie_baixas where codigo_titulo = '928002') is not null then raise exception 'baixa cancelada ficou com data'; end if;
  if (select c.efetivada from public.contas_do_resultado('stella') c where c.id = v_b.id) then raise exception 'conta de baixa cancelada continuou paga'; end if;

  -- Título excluído no Omie: volta a poder ser enviado (issue 57), sem pendência, e a conta não acusa "paga no ProDoctor, aberta no Omie".
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados, excluido)
  values ('stella', 'conta_pagar', '928001', 'Teste 28', '{}', true);
  perform public.conferir_envios_do_omie();
  if not exists (select 1 from public.omie_envios where chave = 'PD-TESTE28-1' and estado = 'pendente' and excluido_em is not null)
     or exists (select 1 from public.pendencias where tipo = 'titulo_excluido_no_omie' and estado = 'aberta' and referencia = 'PD-TESTE28-1') then
    raise exception 'título excluído no Omie não foi solto';
  end if;
  if exists (select 1 from public.pendencias where tipo = 'paga_no_prodoctor_aberta_no_omie' and estado = 'aberta'
                                               and detalhes ->> 'conta_id' = v_a.id::text) then
    raise exception 'título excluído também acusou paga no ProDoctor';
  end if;

  raise exception 'TESTE_OK';
end $$;
