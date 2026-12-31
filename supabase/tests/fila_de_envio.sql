-- Issue 57: a fila de envio ao Omie. Roda numa transação que termina em TESTE_OK (tudo volta). Troca `fila_do_omie` por uma
-- lista de teste dentro da transação: o que pode ir ao Omie já é testado em envio_omie.sql; aqui é só a fila.
do $$
declare
  -- Um usuário que existe: a auditoria aponta para auth.users.
  v_u uuid := (select id from auth.users order by created_at limit 1);
  v_n integer;
  v_aud integer;
  v_taxa public.contas_pagar_receber;
  v_venda bigint;
begin
  create table public.teste_da_fila (chave text, app text, unidade text, natureza text, tipo text, valor numeric,
                                     bloqueios text[], situacao text, origem jsonb, contas bigint[],
                                     vencimento date default (now() at time zone 'America/Sao_Paulo')::date);
  -- A situação de cada conta, no lugar da leitura do resultado.
  create table public.teste_do_resultado (id bigint, aberta boolean);
  create or replace function public.contas_do_resultado(p_aba text)
  returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date, unidade text,
                 categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean, abaixo_da_linha boolean,
                 valor numeric, cliente_fornecedor text, tipo_cliente_fornecedor text, id bigint, numero text, conta text,
                 forma_efetivacao text, item text, natureza_do_plano text)
  language plpgsql stable set search_path = '' as $f$
  begin
    return query select null::text, r.aberta, not r.aberta, null::date, null::date, null::text, null::bigint, null::text, null::text,
                        null::text, false, false, null::numeric, null::text, null::text, r.id, null::text, null::text, null::text,
                        null::text, null::text
                   from public.teste_do_resultado r;
  end $f$;
  create or replace function public.fila_do_omie(p_chaves text[] default null)
  returns table (chave text, app text, unidade text, natureza text, tipo text, contas bigint[], numeros text[],
                 vencimento date, valor numeric, natureza_do_plano text, item text, categoria text,
                 codigo_categoria text, codigo_departamento text, id_conta_corrente text,
                 cliente_nome text, cliente_codigo_omie text, cliente_integracao text, cliente_documento text,
                 cliente_a_criar boolean, bloqueios text[], situacao text, origem jsonb, enviado jsonb, codigo_omie text,
                 erro text, envio_ligado boolean)
  language sql stable set search_path = '' as $f$
    select t.chave, t.app, t.unidade, t.natureza, t.tipo, t.contas, null::text[], t.vencimento, t.valor, null, null, null, null,
           null, null, null, null, null, null, false, t.bloqueios, t.situacao, t.origem, null::jsonb, null, null, a.envio_ligado
      from public.teste_da_fila t join public.omie_apps a on a.codigo = t.app
     where p_chaves is null or t.chave = any (p_chaves);
  $f$;
  delete from public.omie_fila_de_envio;
  update public.sync_jobs set estado = 'concluido' where estado in ('pendente', 'executando');
  update public.omie_apps set envio_ligado = false, envio_automatico_receber = false, envio_automatico_pagar = false, data_de_corte = null;
  insert into public.teste_da_fila (chave, app, unidade, natureza, tipo, valor, bloqueios, situacao, origem) values
    ('PD-T-1-1', 'stella', 'stella', 'receber', 'conta', 100.10, '{}', 'nova', '{"valor":"100.10"}'),
    ('PD-T-1-2', 'stella', 'stella', 'receber', 'conta', 50, '{categoria}', 'nova', '{"valor":"50"}'),
    ('PD-T-1-3', 'stella', 'stella', 'receber', 'conta', 70, '{}', 'mudou', '{"valor":"70"}'),
    ('PD-T-1-4', 'sabin', 'sabin', 'receber', 'conta', 30, '{}', 'nova', '{"valor":"30"}'),
    ('PD-T-1-5', 'stella', 'stella', 'pagar', 'conta', 20, '{}', 'nova', '{"valor":"20"}'),
    ('PD-T-1-6', 'stella', 'stella', 'pagar', 'conta', 99, '{sem_aprovacao}', 'nova', '{"valor":"99"}'),
    ('HUB-TX-P-STELLA-20270110', 'stella', 'stella', 'pagar', 'taxa_de_cartao', 3.33, '{}', 'nova', '{"valor":"3.33"}'),
    ('HUB-RPM-STELLA-1-202701', 'stella', 'stella', 'pagar', 'repasse', 500, '{}', 'nova', '{"valor":"500"}');

  -- A chave: precisa do envio ligado e do corte; audita; não regrava igual.
  begin
    perform public.definir_envio_automatico('stella', true, null);
    raise exception 'ligou sem o envio ligado';
  exception when raise_exception then if sqlerrm not like 'Ligue primeiro%' then raise; end if; end;
  update public.omie_apps set envio_ligado = true;
  begin
    perform public.definir_envio_automatico('stella', true, null);
    raise exception 'ligou sem data de corte';
  exception when raise_exception then if sqlerrm not like 'Defina primeiro%' then raise; end if; end;
  update public.omie_apps set data_de_corte = '2027-01-01';
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'automático desligado enfileirou'; end if;
  select count(*) into v_aud from public.auditoria where acao = 'envio_automatico_ligado';
  if not public.definir_envio_automatico('stella', true, null) then raise exception 'não ligou'; end if;
  if public.definir_envio_automatico('stella', true, null) then raise exception 'religou igual'; end if;
  if (select count(*) from public.auditoria where acao = 'envio_automatico_ligado') <> v_aud + 1 then raise exception 'chave não auditada'; end if;

  -- Espera a sincronização das contas.
  insert into public.sync_jobs (empresa, rota, caminho_da_lista, chave_idempotencia)
  values ('T', '/api/v1/Exportacoes/ContasPagarReceber', 'x', 'teste-57');
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'não esperou a sincronização'; end if;
  update public.sync_jobs set estado = 'concluido' where chave_idempotencia = 'teste-57';

  -- Só a receber, nova, pronta, do app ligado; e uma vez só.
  if public.enfileirar_envio_automatico() <> 1 then raise exception 'automático pegou o que não devia'; end if;
  if not exists (select 1 from public.omie_fila_de_envio where chave = 'PD-T-1-1' and automatico and pedido_por is null) then
    raise exception 'automático não pegou a conta certa';
  end if;
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'enfileirou duas vezes'; end if;

  -- Posse: quem pegou, pegou. Três erros e falha; o automático não insiste na mesma origem, mas volta se ela mudar.
  for i in 1..3 loop
    select count(*) into v_n from public.reivindicar_envios(50, 60);
    if v_n <> 1 then raise exception 'tentativa % pegou %', i, v_n; end if;
    if exists (select 1 from public.reivindicar_envios(50, 60)) then raise exception 'pegou de novo com posse'; end if;
    perform public.concluir_envios('[{"chave":"PD-T-1-1","resultado":"erro","motivo":"x"}]');
    if i < 3 and exists (select 1 from public.reivindicar_envios(50, 60)) then raise exception 'não esperou entre tentativas'; end if;
    update public.omie_fila_de_envio set disponivel_em = now();
  end loop;
  if (select estado from public.omie_fila_de_envio where chave = 'PD-T-1-1') <> 'falhou' then raise exception 'não falhou na terceira'; end if;
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'insistiu no que falhou'; end if;
  update public.teste_da_fila set origem = '{"valor":"101"}', valor = 101 where chave = 'PD-T-1-1';
  if public.enfileirar_envio_automatico() <> 1 then raise exception 'não voltou depois de mudar'; end if;

  -- Vencida não vai no automático (a que vence hoje foi, acima), mas continua no envio em massa.
  update public.teste_da_fila set vencimento = vencimento - 1 where chave = 'PD-T-1-1';
  if exists (select 1 from public.prontos_para_o_automatico() p where p.chave = 'PD-T-1-1') then raise exception 'vencida no automático'; end if;
  -- Venceu esperando na fila: a do automático sai; a pedida por alguém vai.
  update public.omie_fila_de_envio
     set origem = origem || jsonb_build_object('vencimento', to_char((now() at time zone 'America/Sao_Paulo') - interval '1 day', 'YYYY-MM-DD'))
   where chave = 'PD-T-1-1';
  if exists (select 1 from public.reivindicar_envios(50, 60)) then raise exception 'mandou a que venceu na fila'; end if;
  if (select estado from public.omie_fila_de_envio where chave = 'PD-T-1-1') <> 'descartado' then raise exception 'não descartou a vencida'; end if;
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'a vencida voltou à fila sozinha'; end if;
  update public.omie_fila_de_envio set estado = 'pendente', automatico = false, pedido_por = v_u where chave = 'PD-T-1-1';
  if (select count(*) from public.reivindicar_envios(50, 60)) <> 1 then raise exception 'a vencida pedida por alguém não foi'; end if;
  delete from public.omie_fila_de_envio;
  if public.enfileirar_envio_em_massa('receber', 'stella', 1, 101, v_u) <> 1 then raise exception 'a vencida não foi em massa'; end if;
  delete from public.omie_fila_de_envio;
  update public.teste_da_fila set vencimento = vencimento + 1 where chave = 'PD-T-1-1';
  if public.enfileirar_envio_automatico() <> 1 then raise exception 'a que vence hoje não foi'; end if;

  -- Posse vencida volta à fila; desligar tira o que o automático pediu.
  perform public.reivindicar_envios(50, 60);
  update public.omie_fila_de_envio set posse_ate = now() - interval '1 second';
  if (select count(*) from public.reivindicar_envios(50, 60)) <> 1 then raise exception 'posse vencida não voltou'; end if;
  update public.omie_fila_de_envio set estado = 'pendente', posse_ate = null;
  perform public.definir_envio_automatico('stella', false, null);
  if (select estado from public.omie_fila_de_envio where chave = 'PD-T-1-1') <> 'descartado' then raise exception 'desligar não limpou a fila'; end if;

  select count(*) into v_aud from public.auditoria where acao = 'envio_em_massa_pedido' and usuario_id = v_u;
  -- Em massa: recusa quantidade ou total diferente e não grava nada; pega a pagar pronta e a taxa, nunca a sem aprovação,
  -- o repasse nem a que mudou.
  delete from public.omie_fila_de_envio;
  begin
    perform public.enfileirar_envio_em_massa('pagar', 'todas', 2, 23.34, v_u);
    raise exception 'aceitou total errado';
  exception when raise_exception then if sqlerrm not like 'As contas prontas mudaram%' then raise; end if; end;
  if exists (select 1 from public.omie_fila_de_envio) then raise exception 'gravou com total errado'; end if;
  begin
    perform public.enfileirar_envio_em_massa('pagar', 'todas', 2, 23.33, null);
    raise exception 'aceitou sem usuário';
  exception when raise_exception then if sqlerrm <> 'Pedido inválido.' then raise; end if; end;
  if public.enfileirar_envio_em_massa('pagar', 'todas', 2, 23.33, v_u) <> 2 then raise exception 'em massa a pagar errado'; end if;
  if public.enfileirar_envio_em_massa('receber', 'sabin', 1, 30, v_u) <> 1 then raise exception 'em massa por unidade errado'; end if;
  if (select count(*) from public.auditoria where acao = 'envio_em_massa_pedido' and usuario_id = v_u) <> v_aud + 2 then
    raise exception 'envio em massa não auditado';
  end if;

  -- Um lote é de um pedido só: o de uma pessoa não se mistura com o automático.
  perform public.definir_envio_automatico('stella', true, null);
  perform public.enfileirar_envio_automatico();
  if (select count(distinct coalesce(r.pedido_por::text, 'auto')) from public.reivindicar_envios(50, 60) r) <> 1 then
    raise exception 'lote misturou pedidos';
  end if;
  if (select count(*) from public.reivindicar_envios(50, 60)) = 0 then raise exception 'o outro pedido não saiu'; end if;

  -- A pagar: chave própria. Vai a conta aprovada (sem bloqueio) e em aberto; não vai a sem aprovação, a já paga no
  -- ProDoctor nem o repasse. A taxa espera todas as vendas ligadas a ela.
  delete from public.omie_fila_de_envio;
  perform public.definir_envio_automatico('stella', false, null);
  select c.* into v_taxa from public.contas_pagar_receber c
    join public.contas_pagar_receber v on v.empresa = c.empresa and v.codigo_local = c.codigo_local
     and v.numero = c.conta_pagar_receber_pai and v.natureza_da_conta = 'receber' and v.visto_na_ultima_sync
   where c.natureza_da_conta = 'pagar' order by c.id limit 1;
  select v.id into v_venda from public.contas_pagar_receber v
   where v.empresa = v_taxa.empresa and v.codigo_local = v_taxa.codigo_local and v.numero = v_taxa.conta_pagar_receber_pai;
  if v_venda is null then raise exception 'sem taxa de cartão ligada a uma venda para testar'; end if;
  insert into public.teste_do_resultado values (-5, true), (-7, false), (v_taxa.id, true), (v_venda, true);
  update public.teste_da_fila set contas = array[-5] where chave = 'PD-T-1-5';
  update public.teste_da_fila set contas = array[v_taxa.id] where chave like 'HUB-TX-%';
  insert into public.teste_da_fila values
    ('PD-T-1-7', 'stella', 'stella', 'pagar', 'conta', 40, '{}', 'nova', '{"valor":"40"}', array[-7]);
  if public.enfileirar_envio_automatico() <> 0 then raise exception 'a pagar foi com a chave desligada'; end if;
  if not public.definir_envio_automatico('stella', true, null, 'pagar') then raise exception 'não ligou o automático a pagar'; end if;
  if (select envio_automatico_receber from public.omie_apps where codigo = 'stella') then raise exception 'ligou também o a receber'; end if;
  v_n := public.enfileirar_envio_automatico();
  if v_n <> 1 or not exists (select 1 from public.omie_fila_de_envio where chave = 'PD-T-1-5' and automatico) then
    raise exception 'automático a pagar pegou o que não devia';
  end if;
  update public.teste_do_resultado set aberta = false where id = v_venda;
  v_n := public.enfileirar_envio_automatico();
  if v_n <> 1 or not exists (select 1 from public.omie_fila_de_envio where chave like 'HUB-TX-%') then
    raise exception 'a taxa não foi depois da venda recebida';
  end if;
  -- Uma conta do título sem venda recebida segura o título inteiro.
  update public.teste_da_fila set contas = array[v_taxa.id, -5] where chave like 'HUB-TX-%';
  if exists (select 1 from public.prontos_para_o_automatico() p where p.chave like 'HUB-TX-%') then
    raise exception 'a taxa foi com uma venda em falta';
  end if;
  perform public.definir_envio_automatico('stella', false, null, 'pagar');
  if exists (select 1 from public.omie_fila_de_envio where natureza = 'pagar' and estado = 'pendente') then
    raise exception 'desligar o a pagar não limpou a fila';
  end if;

  raise exception 'TESTE_OK';
end $$;
