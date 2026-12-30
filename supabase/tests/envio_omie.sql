-- Issue 26: fila "A enviar ao Omie" e envio. Roda numa transação que termina em TESTE_OK (tudo volta).
do $$
declare
  v_conta bigint;
  v_item text;
  v_natureza text;
  v_chave text;
  v_t record;
  v_n integer;
  v_aud integer;
  v_pend bigint;
  v_dia date;
  v_p record;
  v_soma numeric;
begin
  -- De-para de teste completo para a Stella.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados) values
    ('stella', 'categoria', '9.91.01', 'Teste despesa',
     '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
    ('stella', 'departamento', 'D26', 'Teste', '{"inativo":"N"}'),
    ('stella', 'conta_corrente', '26026', 'Teste', '{"inativo":"N","bloqueado":"N"}'),
    ('stella', 'conta_corrente', '26027', 'Teste bloqueada', '{"inativo":"N","bloqueado":"S"}');
  perform public.definir_departamento_da_unidade('stella', 'D26', null);

  -- Conta corrente: só ativa e do app da unidade; audita e não regrava igual.
  begin
    perform public.definir_conta_corrente_da_unidade('stella', '26027', null);
    raise exception 'aceitou conta corrente bloqueada';
  exception when raise_exception then
    if sqlerrm not like '%não existe ativa%' then raise; end if;
  end;
  select count(*) into v_aud from public.auditoria where acao = 'conta_corrente_do_omie_alterada';
  if not public.definir_conta_corrente_da_unidade('stella', '26026', null) then raise exception 'não gravou a conta corrente'; end if;
  if public.definir_conta_corrente_da_unidade('stella', '26026', null) then raise exception 'regravou a mesma conta corrente'; end if;
  if (select count(*) from public.auditoria where acao = 'conta_corrente_do_omie_alterada') <> v_aud + 2 then -- uma linha por natureza
    raise exception 'auditoria da conta corrente errada';
  end if;

  -- Uma conta a pagar em aberto de fornecedor da Stella (sem data de corte, a fila só tem as em aberto).
  update public.omie_apps set data_de_corte = null;
  select c.id, c.natureza_do_plano, c.item into v_conta, v_natureza, v_item
    from public.contas_do_resultado('todas') c
   where not c.fora and c.aberta and c.unidade = 'stella' and c.natureza_do_plano = 'pagar'
     and c.tipo_cliente_fornecedor = 'Fornecedor' and c.categoria_slug is distinct from 'taxa-de-cartao'
     and not exists (select 1 from public.omie_envio_contas ec where ec.conta_id = c.id)
   order by c.id limit 1;
  if v_conta is null then raise exception 'sem conta a pagar em aberto de fornecedor da Stella para testar'; end if;
  perform public.definir_categoria_omie_do_item('stella', v_natureza, v_item, '9.91.01', null);

  select * into v_t from public.titulos_do_omie() t where v_conta = any (t.contas);
  v_chave := v_t.chave;
  if v_chave !~ '^PD-[A-Z0-9_]+-[0-9]+-[0-9]+$' then raise exception 'chave fora do formato: %', v_chave; end if;
  if v_t.situacao <> 'nova' or v_t.tipo <> 'conta' or cardinality(v_t.contas) <> 1 then raise exception 'título novo errado: %', row_to_json(v_t); end if;
  -- 21/12/2026: a conta a pagar em aberto espera aprovação no Hub antes de ir ao Omie.
  if v_t.bloqueios <> '{sem_aprovacao}' then raise exception 'conta a pagar sem aprovação não bloqueou: %', v_t.bloqueios; end if;
  select * into v_p from public.prontidao_omie_das_contas(array[v_conta]);
  if v_p.aprovacao <> 'esperando' or v_p.chave <> v_t.chave or v_p.valor <> v_t.valor then
    raise exception 'tabela de contas não mostra a espera: %', row_to_json(v_p);
  end if;
  begin
    perform public.registrar_aprovacao_omie(v_t.chave, 'aprovado', v_t.valor + 1, null, null);
    raise exception 'aprovou conta com valor errado';
  exception when raise_exception then
    if sqlerrm not like 'O valor mudou%' then raise; end if;
  end;
  perform public.registrar_aprovacao_omie(v_t.chave, 'devolvido', v_t.valor, 'Conferir a nota', null);
  select * into v_t from public.titulos_do_omie() t where v_conta = any (t.contas);
  select * into v_p from public.prontidao_omie_das_contas(array[v_conta]);
  if v_t.bloqueios <> '{devolvido}' or v_p.aprovacao <> 'devolvida' or v_p.motivo <> 'Conferir a nota' then
    raise exception 'conta devolvida: % / %', v_t.bloqueios, row_to_json(v_p);
  end if;
  select count(*) into v_aud from public.auditoria where acao = 'conta_aprovada' and entidade_id = v_chave;
  if public.registrar_aprovacoes_omie(array[v_chave], array[v_t.valor], 'aprovado', null, null) <> 1 then
    raise exception 'aprovação em lote não gravou';
  end if;
  if public.registrar_aprovacoes_omie(array[v_chave], array[v_t.valor], 'aprovado', null, null) <> 0 then
    raise exception 'aprovou a conta duas vezes';
  end if;
  if (select count(*) from public.auditoria where acao = 'conta_aprovada' and entidade_id = v_chave) <> v_aud + 1 then
    raise exception 'aprovação da conta não auditada';
  end if;
  select * into v_t from public.titulos_do_omie() t where v_conta = any (t.contas);
  select * into v_p from public.prontidao_omie_das_contas(array[v_conta]);
  if v_t.bloqueios <> '{}' or v_p.aprovacao <> 'aprovada' then raise exception 'conta aprovada: % / %', v_t.bloqueios, row_to_json(v_p); end if;

  -- Conta a receber e conta já paga no ProDoctor não passam por aprovação.
  begin
    perform public.registrar_aprovacao_omie(f.chave, 'aprovado', f.valor, null, null)
       from public.fila_do_omie() f where f.natureza = 'receber' and f.tipo = 'conta' limit 1;
    if found then raise exception 'aprovou conta a receber'; end if;
  exception when raise_exception then
    if sqlerrm not like 'Este título não passa por aprovação%' then raise; end if;
  end;
  if exists (select 1 from public.titulos_do_omie() t where t.natureza = 'receber' and t.bloqueios && '{sem_aprovacao,devolvido}') then
    raise exception 'conta a receber esperando aprovação';
  end if;
  if exists (select 1 from public.prontidao_omie_das_contas(array(
               select r.id from public.contas_do_resultado('todas') r
                where r.natureza = 'pagar' and not r.fora and not r.aberta limit 50)) p where p.aprovacao is not null) then
    raise exception 'conta paga no ProDoctor esperando aprovação';
  end if;
  if v_t.codigo_categoria <> '9.91.01' or v_t.codigo_departamento <> 'D26' or v_t.id_conta_corrente <> '26026' then
    raise exception 'de-para errado no título: %', row_to_json(v_t);
  end if;
  if v_t.cliente_integracao !~ '^HUB-[0-9A-F]{24}$' then raise exception 'integração do fornecedor errada: %', v_t.cliente_integracao; end if;

  -- Chave liga/desliga: nasce desligada, audita, não regrava igual.
  update public.omie_apps set envio_ligado = false;
  if (select envio_ligado from public.fila_do_omie(array[v_chave])) then raise exception 'envio nasceu ligado'; end if;
  select count(*) into v_aud from public.auditoria where acao = 'envio_ao_omie_ligado';
  if not public.definir_envio_ligado('stella', true, null) then raise exception 'não ligou'; end if;
  if public.definir_envio_ligado('stella', true, null) then raise exception 'religou igual'; end if;
  if (select count(*) from public.auditoria where acao = 'envio_ao_omie_ligado') <> v_aud + 1 then raise exception 'auditoria do liga errada'; end if;
  if not (select envio_ligado from public.fila_do_omie(array[v_chave])) then raise exception 'fila não viu o envio ligado'; end if;

  -- Erro no primeiro envio: fica pendente, visível e na fila.
  perform public.registrar_envio_omie(v_chave, 'stella', 'pagar', 'conta', v_t.contas, v_t.origem, '{"x":1}', null,
                                      'Categoria inválida', '{"faultstring":"Categoria inválida"}', null);
  select * into v_t from public.fila_do_omie(array[v_chave]);
  if v_t.situacao <> 'erro' or v_t.erro <> 'Categoria inválida' then raise exception 'erro não ficou na fila: %', row_to_json(v_t); end if;

  -- Sucesso: sai da fila, a conta aparece como enviada, auditado.
  select count(*) into v_aud from public.auditoria where acao = 'titulo_enviado_ao_omie' and entidade_id = v_chave;
  perform public.registrar_envio_omie(v_chave, 'stella', 'pagar', 'conta', v_t.contas, v_t.origem, '{"x":1}', '900001',
                                      null, '{"codigo_lancamento_omie":900001,"codigo_status":"0"}', null);
  if exists (select 1 from public.fila_do_omie(array[v_chave])) then raise exception 'título enviado continuou na fila'; end if;
  if (select situacao from public.titulos_do_omie() where chave = v_chave) <> 'enviado' then raise exception 'não ficou enviado'; end if;
  if (select envio from public.prontidao_omie_das_contas(array[v_conta])) <> 'enviado' then raise exception 'conta não aparece enviada'; end if;
  if (select count(*) from public.auditoria where acao = 'titulo_enviado_ao_omie' and entidade_id = v_chave) <> v_aud + 1 then
    raise exception 'envio não auditado';
  end if;

  -- Reenviar o mesmo não duplica: um título por chave.
  perform public.registrar_envio_omie(v_chave, 'stella', 'pagar', 'conta', v_t.contas, v_t.origem, '{"x":1}', '900001', null, null, null);
  select count(*) into v_n from public.omie_envios where chave = v_chave;
  if v_n <> 1 then raise exception 'reenvio duplicou: %', v_n; end if;
  select count(*) into v_n from public.omie_envio_contas ec join public.omie_envios e on e.id = ec.envio_id where e.chave = v_chave;
  if v_n <> 1 then raise exception 'reenvio duplicou as contas: %', v_n; end if;

  -- Título sem conta: só o repasse vai sem conta do ProDoctor (issue 27).
  begin
    perform public.registrar_envio_omie('PD-X-1-1', 'stella', 'pagar', 'conta', '{}', '{}', null, '1', null, null, null);
    raise exception 'aceitou conta sem conta';
  exception when raise_exception then
    if sqlerrm not like '%título sem conta%' then raise; end if;
  end;

  -- Mudou no ProDoctor: volta para a fila como "mudou", com o antes e o depois.
  update public.contas_pagar_receber
     set debito_valor = coalesce(debito_valor, 0) + 1
   where id = v_conta;
  select * into v_t from public.fila_do_omie(array[v_chave]);
  if v_t.situacao is distinct from 'mudou' then raise exception 'mudança não voltou à fila: %', v_t.situacao; end if;
  if v_t.enviado ->> 'valor' = v_t.origem ->> 'valor' then raise exception 'antes e depois iguais'; end if;

  -- Issue 51: sem a fila /omie, o enviado que mudou vira pendência na Conferência, uma só, com a conta.
  delete from public.pendencias where tipo = 'titulo_do_omie_mudou';
  perform public.conferir_envios_do_omie();
  perform public.conferir_envios_do_omie();
  select count(*) into v_n from public.pendencias
   where tipo = 'titulo_do_omie_mudou' and referencia = v_chave and estado = 'aberta'
     and detalhes -> 'contas' @> to_jsonb(array[v_conta]) and detalhes ? 'antes' and detalhes ? 'depois';
  if v_n <> 1 then raise exception 'pendência do título que mudou: %', v_n; end if;

  -- Com baixa no Omie: não volta para a fila, vira pendência; resolver aceita o ProDoctor de agora.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados)
  values ('stella', 'conta_pagar', '900001', 'Teste', '{"status_titulo":"PAGO"}');
  if exists (select 1 from public.fila_do_omie(array[v_chave])) then raise exception 'título com baixa voltou à fila'; end if;
  delete from public.pendencias where tipo = 'titulo_do_omie_mudou_com_baixa';
  perform public.conferir_envios_do_omie();
  perform public.conferir_envios_do_omie();
  select count(*), min(id) into v_n, v_pend from public.pendencias
   where tipo = 'titulo_do_omie_mudou_com_baixa' and referencia = v_chave and estado = 'aberta';
  if v_n <> 1 then raise exception 'pendência do título com baixa: %', v_n; end if;
  if exists (select 1 from public.pendencias where tipo = 'titulo_do_omie_mudou' and referencia = v_chave and estado = 'aberta') then
    raise exception 'a pendência do título que mudou não fechou quando ele ganhou baixa';
  end if;
  perform public.resolver_pendencia(v_pend, null, 'Conferido no Omie');
  if (select situacao from public.titulos_do_omie() where chave = v_chave) <> 'enviado' then
    raise exception 'resolver não aceitou o ProDoctor de agora';
  end if;
  perform public.conferir_envios_do_omie();
  if exists (select 1 from public.pendencias where tipo = 'titulo_do_omie_mudou_com_baixa' and referencia = v_chave and estado = 'aberta') then
    raise exception 'a pendência reabriu';
  end if;

  -- Cancelado não volta a ser enviado.
  delete from public.omie_registros where app = 'stella' and tipo = 'conta_pagar' and codigo_omie = '900001';
  perform public.registrar_cancelamento_omie(v_chave, '{"codigo_status":"0"}', null);
  if exists (select 1 from public.fila_do_omie(array[v_chave])) then raise exception 'cancelado voltou à fila'; end if;
  begin
    perform public.registrar_envio_omie(v_chave, 'stella', 'pagar', 'conta', array[v_conta], '{}', null, '1', null, null, null);
    raise exception 'reenviou cancelado';
  exception when raise_exception then
    if sqlerrm not like '%foi cancelado%' then raise; end if;
  end;

  -- Taxa de cartão: um título por dia e unidade, com a soma exata das contas.
  select r.data_vencimento into v_dia
    from public.contas_do_resultado('todas') r
   where not r.fora and r.aberta and r.categoria_slug = 'taxa-de-cartao' and r.unidade = 'stella'
   group by r.data_vencimento having count(*) > 1 order by r.data_vencimento limit 1;
  if v_dia is not null then
    select sum(coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0)) into v_soma
      from public.contas_do_resultado('todas') r join public.contas_pagar_receber c on c.id = r.id
     where not r.fora and r.aberta and r.categoria_slug = 'taxa-de-cartao' and r.unidade = 'stella' and r.natureza = 'pagar'
       and r.data_vencimento = v_dia;
    select * into v_t from public.titulos_do_omie() where chave = 'HUB-TX-P-STELLA-' || to_char(v_dia, 'YYYYMMDD');
    if v_t.chave is null then raise exception 'taxa do dia sem título'; end if;
    if v_t.tipo <> 'taxa_de_cartao' or cardinality(v_t.contas) < 2 then raise exception 'taxa não agrupou: %', row_to_json(v_t); end if;
    if v_t.valor <> round(v_soma, 2) then raise exception 'taxa com soma errada: % <> %', v_t.valor, v_soma; end if;
    if v_t.cliente_integracao <> 'HUB-OPERADORA-CARTAO' or 'cliente' = any (v_t.bloqueios) or 'sem_aprovacao' = any (v_t.bloqueios) then
      raise exception 'taxa sem a operadora genérica: %', row_to_json(v_t);
    end if;
  end if;

  -- Nenhum dado de paciente sai do Hub: receita de particular vai no genérico "Paciente particular" e a taxa de cartão
  -- na "Operadora de cartão"; a origem guardada também não tem nome.
  if exists (select 1 from public.titulos_do_omie() t
              join public.contas_do_resultado('todas') r on r.id = any (t.contas)
             where r.tipo_cliente_fornecedor = 'Paciente'
               and case when t.tipo = 'taxa_de_cartao'
                        then t.cliente_integracao <> 'HUB-OPERADORA-CARTAO' or t.origem ->> 'cliente' <> 'Operadora de cartão'
                        else t.cliente_nome <> 'Paciente particular' or t.cliente_integracao <> 'HUB-PACIENTE-PARTICULAR'
                             or t.origem ->> 'cliente' <> 'Paciente particular' end) then
    raise exception 'título de paciente com dado do paciente';
  end if;

  raise exception 'TESTE_OK';
end $$;
