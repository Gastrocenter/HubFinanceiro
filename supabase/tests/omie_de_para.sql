-- Issue 25: de-para com o Omie. Roda numa transação que termina em TESTE_OK (tudo volta).
do $$
declare
  v_medico bigint;
  v_outro bigint;
  v_item text;
  v_natureza text;
  v_conta bigint;
  v_faltas text[];
  v_auditorias integer;
  v_r jsonb;
begin
  -- CNPJ: numérico, alfanumérico (exemplo da Receita) e os inválidos.
  if not public.cnpj_valido('11222333000181') then raise exception 'CNPJ numérico válido recusado'; end if;
  if not public.cnpj_valido('12ABC34501DE35') then raise exception 'CNPJ alfanumérico válido recusado'; end if;
  if public.cnpj_valido('11222333000182') then raise exception 'aceitou dígito errado'; end if;
  if public.cnpj_valido('00000000000000') then raise exception 'aceitou repetido'; end if;
  if public.cnpj_valido('12abc34501de35') then raise exception 'aceitou minúscula (a função grava normalizado)'; end if;

  -- Médico PJ: só médico, os dois juntos, normaliza a pontuação, audita e não regrava igual.
  insert into public.profissionais (nome, eh_medico) values ('Teste Médico', true) returning id into v_medico;
  insert into public.profissionais (nome, eh_medico) values ('Teste Outro', false) returning id into v_outro;
  select count(*) into v_auditorias from public.auditoria where acao = 'pj_do_medico_alterado';
  if not public.definir_pj_do_profissional(v_medico, '11.222.333/0001-81', '  Clínica   Teste Ltda ', null) then
    raise exception 'não gravou o PJ';
  end if;
  if (select cnpj || '|' || razao_social from public.profissionais where id = v_medico) <> '11222333000181|Clínica Teste Ltda' then
    raise exception 'não normalizou o PJ';
  end if;
  if public.definir_pj_do_profissional(v_medico, '11222333000181', 'Clínica Teste Ltda', null) then
    raise exception 'regravou o mesmo PJ';
  end if;
  if (select count(*) from public.auditoria where acao = 'pj_do_medico_alterado') <> v_auditorias + 1 then
    raise exception 'auditoria do PJ errada';
  end if;
  begin
    perform public.definir_pj_do_profissional(v_outro, '11222333000181', 'X', null);
    raise exception 'deu PJ a quem não é médico';
  exception when raise_exception then
    if sqlerrm not like '%só médico%' then raise; end if;
  end;
  begin
    perform public.definir_pj_do_profissional(v_medico, '11222333000182', 'X', null);
    raise exception 'aceitou CNPJ inválido';
  exception when raise_exception then
    if sqlerrm not like '%CNPJ inválido%' then raise; end if;
  end;
  begin
    perform public.definir_pj_do_profissional(v_medico, '11222333000181', '', null);
    raise exception 'aceitou CNPJ sem razão social';
  exception when raise_exception then
    if sqlerrm not like '%vão juntos%' then raise; end if;
  end;
  -- Pessoa física: o CPF troca o CNPJ, fica em coluna própria e sai mascarado na auditoria (issue 47).
  if not public.cpf_valido('52998224725') or public.cpf_valido('52998224724') or public.cpf_valido('11111111111') then
    raise exception 'cpf_valido errado';
  end if;
  if not public.definir_pj_do_profissional(v_medico, '529.982.247-25', 'Médico Teste', null) then raise exception 'não gravou o CPF'; end if;
  if not exists (select 1 from public.profissionais where id = v_medico and cpf = '52998224725' and cnpj is null) then
    raise exception 'CPF na coluna errada';
  end if;
  if (select detalhes -> 'depois' ->> 'cpf' from public.auditoria where acao = 'pj_do_medico_alterado' order by id desc limit 1)
     is distinct from '***.982.247-**' then
    raise exception 'CPF sem máscara na auditoria';
  end if;
  begin
    perform public.definir_pj_do_profissional(v_medico, '52998224724', 'X', null);
    raise exception 'aceitou CPF errado';
  exception when others then
    if sqlerrm = 'aceitou CPF errado' then raise; end if;
  end;
  if not public.definir_pj_do_profissional(v_medico, null, null, null) then raise exception 'não apagou o PJ'; end if;

  -- Categoria do Omie: só lançável e do lado certo. Plano de teste próprio nos dois apps.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados) values
    ('stella', 'categoria', '9.90.01', 'Teste despesa',
     '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
    ('sabin', 'categoria', '9.90.01', 'Teste despesa',
     '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
    ('stella', 'categoria', '9.90.02', 'Teste receita',
     '{"totalizadora":"N","conta_inativa":"N","transferencia":"N","conta_despesa":"N","conta_receita":"S"}'),
    ('stella', 'categoria', '9.90', 'Teste totalizadora',
     '{"totalizadora":"S","conta_inativa":"N","transferencia":"N","conta_despesa":"S","conta_receita":"N"}'),
    ('stella', 'departamento', 'D1', 'Teste', '{"inativo":"N"}'),
    ('sabin', 'departamento', 'D2', 'Teste', '{"inativo":"N"}'),
    ('stella', 'departamento', 'D3', 'Teste inativo', '{"inativo":"S"}'),
    ('stella', 'conta_corrente', 'CC1', 'Teste', '{"inativo":"N"}');

  -- Uma conta real da Stella, fora do que não vai ao Omie, que não seja de paciente.
  select c.id, c.natureza_do_plano, c.item into v_conta, v_natureza, v_item
    from public.contas_do_resultado('todas') c
   where not c.fora and c.unidade = 'stella' and c.natureza_do_plano = 'pagar' and c.tipo_cliente_fornecedor = 'Fornecedor'
   limit 1;
  if v_conta is null then raise exception 'sem conta de fornecedor da Stella para testar'; end if;
  delete from public.categoria_omie_do_item where natureza = v_natureza and item = v_item;
  delete from public.departamento_omie_da_unidade;
  delete from public.conta_corrente_omie_da_unidade;

  select faltas into v_faltas from public.prontidao_omie_das_contas(array[v_conta]);
  if v_faltas <> '{categoria,departamento,conta_corrente}' then raise exception 'faltas iniciais erradas: %', v_faltas; end if;

  begin
    perform public.definir_categoria_omie_do_item('stella', v_natureza, v_item, '9.90.02', null);
    raise exception 'aceitou categoria de receita num item a pagar';
  exception when raise_exception then
    if sqlerrm not like '%não aceita lançamento%' then raise; end if;
  end;
  begin
    perform public.definir_categoria_omie_do_item('stella', v_natureza, v_item, '9.90', null);
    raise exception 'aceitou totalizadora';
  exception when raise_exception then
    if sqlerrm not like '%não aceita lançamento%' then raise; end if;
  end;
  if not public.definir_categoria_omie_do_item('stella', v_natureza, v_item, '9.90.01', null) then raise exception 'não ligou'; end if;
  if public.definir_categoria_omie_do_item('stella', v_natureza, v_item, '9.90.01', null) then raise exception 'religou igual'; end if;
  -- Issue 58: a ligação é do app. A da Stella não vale na Sabin, e a sugerida não troca a que existe.
  if exists (select 1 from public.categoria_omie_do_item where app = 'sabin' and natureza = v_natureza and item = v_item) then
    raise exception 'ligou nos dois apps';
  end if;
  begin
    perform public.definir_categoria_omie_do_item('sabin', 'receber', v_item, '9.90.02', null);
    raise exception 'aceitou categoria de outro app';
  exception when raise_exception then
    if sqlerrm = 'aceitou categoria de outro app' then raise; end if;
  end;
  if public.ligar_categorias_omie_sugeridas('sabin', v_natureza, jsonb_build_array(jsonb_build_object('item', v_item, 'codigo', '9.90.01')), null) <> 1 then
    raise exception 'não ligou a sugerida';
  end if;
  begin
    perform public.ligar_categorias_omie_sugeridas('sabin', v_natureza, jsonb_build_array(jsonb_build_object('item', v_item, 'codigo', '9.90.01')), null);
    raise exception 'a sugerida trocou a que existe';
  exception when raise_exception then
    if sqlerrm not like '%já foi ligado%' then raise; end if;
  end;

  begin
    perform public.definir_departamento_da_unidade('stella', 'D2', null);
    raise exception 'aceitou departamento de outro app';
  exception when raise_exception then
    if sqlerrm not like '%não existe ativo%' then raise; end if;
  end;
  begin
    perform public.definir_departamento_da_unidade('stella', 'D3', null);
    raise exception 'aceitou departamento inativo';
  exception when raise_exception then
    if sqlerrm not like '%não existe ativo%' then raise; end if;
  end;
  perform public.definir_departamento_da_unidade('stella', 'D1', null);
  -- Issue 26: a conta corrente da unidade também falta até ser escolhida.
  perform public.definir_conta_corrente_da_unidade('stella', 'CC1', null);

  select faltas into v_faltas from public.prontidao_omie_das_contas(array[v_conta]);
  if v_faltas <> '{}' then raise exception 'conta ligada ainda com faltas: %', v_faltas; end if;

  -- A categoria que some do app volta a faltar.
  update public.omie_registros set excluido = true where app = 'stella' and tipo = 'categoria' and codigo_omie = '9.90.01';
  select faltas into v_faltas from public.prontidao_omie_das_contas(array[v_conta]);
  if v_faltas <> '{categoria}' then raise exception 'categoria excluída não voltou a faltar: %', v_faltas; end if;

  -- Pendências: nenhuma sem data de corte; com corte, abre; ligando, fecha; não se resolvem à mão.
  delete from public.pendencias where tipo in ('item_sem_categoria_do_omie', 'unidade_sem_departamento_do_omie');
  update public.omie_apps set data_de_corte = null;
  v_r := public.conferir_de_para_do_omie();
  if (v_r ->> 'novas')::int <> 0 then raise exception 'abriu pendência sem data de corte: %', v_r; end if;
  update public.omie_apps set data_de_corte = '2027-01-01' where codigo = 'stella';
  perform public.conferir_de_para_do_omie();
  if not exists (select 1 from public.pendencias where tipo = 'item_sem_categoria_do_omie' and empresa = 'stella'
                  and referencia = v_natureza || ':' || v_item and estado = 'aberta') then
    raise exception 'não abriu a pendência do item';
  end if;
  if exists (select 1 from public.pendencias where tipo like '%_do_omie' and empresa = 'sabin' and estado = 'aberta') then
    raise exception 'abriu pendência no app sem corte';
  end if;
  if exists (select 1 from public.pendencias where tipo = 'unidade_sem_departamento_do_omie' and estado = 'aberta') then
    raise exception 'abriu pendência de departamento com o departamento ligado';
  end if;
  begin
    perform public.resolver_pendencia((select id from public.pendencias where tipo = 'item_sem_categoria_do_omie'
                                         and estado = 'aberta' limit 1), null, 'na mão');
    raise exception 'resolveu à mão';
  exception when raise_exception then
    if sqlerrm not like '%não à mão%' then raise; end if;
  end;
  update public.omie_registros set excluido = false where app = 'stella' and tipo = 'categoria' and codigo_omie = '9.90.01';
  perform public.conferir_de_para_do_omie();
  if exists (select 1 from public.pendencias where tipo = 'item_sem_categoria_do_omie' and empresa = 'stella'
              and referencia = v_natureza || ':' || v_item and estado = 'aberta') then
    raise exception 'a pendência do item não fechou';
  end if;

  -- Cadastro ligado: só a cliente do mesmo app e a nome que existe nas contas.
  insert into public.omie_registros (app, tipo, codigo_omie, descricao, dados) values ('stella', 'cliente', '777', 'Teste', '{}');
  begin
    perform public.definir_cadastro_omie('sabin', 'Fornecedor',
      (select btrim(cliente_fornecedor) from public.contas_pagar_receber where id = v_conta), '777', null);
    raise exception 'ligou a cliente de outro app';
  exception when raise_exception then
    if sqlerrm not like '%não existe no app%' then raise; end if;
  end;
  if not public.definir_cadastro_omie('stella', 'Fornecedor',
       (select btrim(cliente_fornecedor) from public.contas_pagar_receber where id = v_conta), '777', null) then
    raise exception 'não ligou o cadastro';
  end if;
  begin
    perform public.definir_cadastro_omie('stella', 'Fornecedor', 'Nome que não existe em conta', '777', null);
    raise exception 'ligou nome que não está em conta';
  exception when raise_exception then
    if sqlerrm not like '%nenhuma conta%' then raise; end if;
  end;

  raise exception 'TESTE_OK';
end $$;
