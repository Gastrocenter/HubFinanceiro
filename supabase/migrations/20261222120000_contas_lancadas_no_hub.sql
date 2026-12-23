-- Issue 52 (ADR-0008), decidido com o usuário em 22/12/2026: conta a pagar lançada no Hub, numa conta única ou em
-- parcelas. A recorrência mensal fica para depois.
--
-- A conta do Hub mora na mesma tabela das contas do ProDoctor, com empresa e codigo_local 'HUB'. Assim ela entra nas telas
-- de contas, no DRE, no Dashboard, na aprovação e no envio ao Omie pelos mesmos caminhos, sem regra nova:
--  - categoria, linha do DRE, unidade e categoria do Omie saem do item do plano financeiro escolhido, como na conta do
--    ProDoctor (grupo_receita_despesa e nome_grupo_receita_despesa);
--  - a sincronização do ProDoctor só lê e marca contas da empresa do job (aplicar_mes_de_contas, conferir_contas_do_job):
--    a conta do Hub nunca "some do ProDoctor" nem entra na conciliação;
--  - a chave do título no Omie segue a regra de hoje: PD-HUB-HUB-<numero>;
--  - a baixa e o comprovante vêm do Omie, como nas outras (decidido em 22/12/2026: o Hub não marca conta como paga).
-- Editar e excluir: só quem lançou, enquanto a conta não está aprovada nem no Omie. Quem lançou não aprova (ADR-0008).

-- 1. A origem na conta.
alter table public.contas_pagar_receber
  add column lancado_por uuid references auth.users (id) on delete set null,
  add column lancamento bigint,
  add column parcela smallint,
  add column parcelas smallint,
  add constraint contas_do_hub_marcadas check (
    (empresa = 'HUB') = (codigo_local = 'HUB')
    and (empresa = 'HUB') = (lancamento is not null)
    and (lancamento is null or (parcelas between 1 and 24 and parcela between 1 and parcelas)));

create index contas_pagar_receber_lancado_por_idx on public.contas_pagar_receber (lancado_por);
create index contas_pagar_receber_lancamento_idx on public.contas_pagar_receber (lancamento) where lancamento is not null;

create sequence public.contas_do_hub_numero_seq;
create sequence public.contas_do_hub_lancamento_seq;
revoke all on sequence public.contas_do_hub_numero_seq, public.contas_do_hub_lancamento_seq from public, anon, authenticated;
grant usage on sequence public.contas_do_hub_numero_seq, public.contas_do_hub_lancamento_seq to service_role;

-- 2. O que o formulário oferece: os itens de despesa do plano que aceitam lançamento (com a categoria do Hub) e os
--    fornecedores que já aparecem nas contas a pagar.
create function public.opcoes_da_conta_do_hub()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', p.codigo, 'nome', public.item_sem_unidade(p.nome),
                                          'raiz', split_part(p.codigo, '.', 1), 'categoria', k.nome)
                       order by split_part(p.codigo, '.', 1), public.item_sem_unidade(p.nome))
        from public.plano_financeiro p
        left join public.categoria_do_item ci on ci.natureza = 'pagar' and ci.item = public.item_sem_unidade(p.nome)
        left join public.categorias k on k.id = ci.categoria_id
       where p.tipo = 'grupo_receita_despesa' and p.permite_lancamento and p.visto_na_ultima_sync
         and split_part(p.codigo, '.', 1) in ('1', '2', '3') and public.natureza_do_plano(p.codigo) = 'pagar'), '[]'),
    'fornecedores', coalesce((
      select jsonb_agg(jsonb_build_object('nome', f.nome, 'tipo', f.tipo) order by f.nome)
        from (select distinct on (lower(btrim(c.cliente_fornecedor))) btrim(c.cliente_fornecedor) as nome,
                     c.tipo_cliente_fornecedor as tipo
                from public.contas_pagar_receber c
               where c.natureza_da_conta = 'pagar' and c.tipo_cliente_fornecedor in ('Fornecedor', 'Prestador de Serviço')
                 and nullif(btrim(c.cliente_fornecedor), '') is not null
               order by lower(btrim(c.cliente_fornecedor)), c.id desc) f), '[]'));
$$;

-- 3. Os dados de uma conta do Hub, conferidos. Só o banco decide se o item vale.
create function public.dados_da_conta_do_hub(p_conta jsonb)
returns table (fornecedor text, tipo text, descricao text, documento text, codigo text, nome_do_item text, valor numeric,
               vencimento date, competencia date)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_fornecedor text := nullif(btrim(coalesce(p_conta ->> 'fornecedor', '')), '');
  v_tipo text := p_conta ->> 'tipo';
  v_descricao text := nullif(btrim(coalesce(p_conta ->> 'descricao', '')), '');
  v_documento text := nullif(btrim(coalesce(p_conta ->> 'documento', '')), '');
  v_codigo text := p_conta ->> 'item';
  v_nome text;
  v_valor numeric;
begin
  if v_fornecedor is null or length(v_fornecedor) > 120 then raise exception 'Escreva o fornecedor (até 120 letras).'; end if;
  if v_tipo is null or v_tipo not in ('Fornecedor', 'Prestador de Serviço') then raise exception 'Tipo de fornecedor inválido.'; end if;
  if v_descricao is null or length(v_descricao) > 200 then raise exception 'Escreva a descrição (até 200 letras).'; end if;
  if length(v_documento) > 60 then raise exception 'O número do documento passa de 60 letras.'; end if;
  if coalesce(p_conta ->> 'valor', '') !~ '^\d{1,12}(\.\d{1,2})?$' then raise exception 'Valor inválido.'; end if;
  v_valor := (p_conta ->> 'valor')::numeric;
  if v_valor <= 0 then raise exception 'O valor precisa ser maior que zero.'; end if;
  if coalesce(p_conta ->> 'vencimento', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Vencimento inválido.'; end if;
  if coalesce(p_conta ->> 'competencia', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Competência inválida.'; end if;

  select p.nome into v_nome
    from public.plano_financeiro p
   where p.tipo = 'grupo_receita_despesa' and p.permite_lancamento and p.visto_na_ultima_sync and p.codigo = v_codigo
     and split_part(p.codigo, '.', 1) in ('1', '2', '3') and public.natureza_do_plano(p.codigo) = 'pagar';
  if v_nome is null then raise exception 'Escolha um item de despesa do plano financeiro.'; end if;

  return query select v_fornecedor, v_tipo, v_descricao, v_documento, v_codigo, v_nome, v_valor,
                      (p_conta ->> 'vencimento')::date, (p_conta ->> 'competencia')::date;
end;
$$;

-- 4. Lançar: uma conta ou N parcelas do mesmo lançamento. A parcela é o valor dividido e cortado nos centavos; a última
--    leva a diferença, para a soma bater com o valor da compra. A parcela i vence i-1 meses depois da primeira.
create function public.lancar_conta_do_hub(p_usuario uuid, p_conta jsonb)
returns table (id bigint, numero text)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  d record;
  v_parcelas integer;
  v_parte numeric;
  v_lancamento bigint;
  v_valor numeric;
  v_id bigint;
  v_numero text;
  v_ids bigint[] := '{}';
  v_numeros text[] := '{}';
begin
  if p_usuario is null then raise exception 'Pedido inválido.'; end if;
  select * into d from public.dados_da_conta_do_hub(p_conta);
  if coalesce(p_conta ->> 'parcelas', '') !~ '^\d{1,2}$' or (p_conta ->> 'parcelas')::integer not between 1 and 24 then
    raise exception 'Parcelas: de 1 a 24.';
  end if;
  v_parcelas := (p_conta ->> 'parcelas')::integer;
  v_parte := trunc(d.valor / v_parcelas, 2);
  if v_parte < 0.01 then raise exception 'O valor é pequeno demais para % parcelas.', v_parcelas; end if;
  v_lancamento := nextval('public.contas_do_hub_lancamento_seq');

  for i in 1..v_parcelas loop
    v_valor := case when i = v_parcelas then d.valor - v_parte * (v_parcelas - 1) else v_parte end;
    v_numero := nextval('public.contas_do_hub_numero_seq')::text;
    insert into public.contas_pagar_receber (
      empresa, codigo_local, numero, mes, data_inclusao, data_vencimento, situacao, tipo_cliente_fornecedor,
      cliente_fornecedor, historico, numero_documento, credito_valor, debito_valor, grupo_receita_despesa,
      nome_grupo_receita_despesa, visto_na_ultima_sync, lancado_por, lancamento, parcela, parcelas)
    values (
      'HUB', 'HUB', v_numero, to_char(d.competencia, 'YYYY-MM'), d.competencia,
      (d.vencimento + make_interval(months => i - 1))::date, 'PAGAR', d.tipo, d.fornecedor,
      d.descricao || case when v_parcelas > 1 then ' (' || i || '/' || v_parcelas || ')' else '' end,
      d.documento, 0, v_valor, d.codigo, d.nome_do_item, true, p_usuario, v_lancamento, i, v_parcelas)
    returning contas_pagar_receber.id into v_id;
    v_ids := v_ids || v_id;
    v_numeros := v_numeros || v_numero;
  end loop;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'conta_lancada', 'contas_pagar_receber', 'HUB:' || v_lancamento,
          jsonb_build_object('lancamento', v_lancamento, 'contas', to_jsonb(v_ids), 'numeros', to_jsonb(v_numeros),
                             'fornecedor', d.fornecedor, 'tipo', d.tipo, 'item', d.codigo, 'valor', d.valor::text,
                             'parcelas', v_parcelas, 'vencimento', d.vencimento, 'competencia', d.competencia));
  return query select x.id, x.numero from unnest(v_ids, v_numeros) as x (id, numero);
end;
$$;

-- 5. Se a conta do Hub ainda pode mudar, e por quem. Devolve a conta travada para a mudança, ou recusa com o motivo.
create function public.conta_do_hub_para_mudar(p_usuario uuid, p_id bigint, p_excluir boolean)
returns public.contas_pagar_receber
language plpgsql
set search_path = ''
as $$
declare
  c public.contas_pagar_receber;
  v_chave text;
  v_decisao text;
begin
  select * into c from public.contas_pagar_receber x where x.id = p_id for update;
  if c.id is null or c.empresa <> 'HUB' then raise exception 'Só conta lançada no Hub pode ser mudada aqui.'; end if;
  if c.lancado_por is distinct from p_usuario then raise exception 'Só quem lançou a conta pode mudá-la.'; end if;
  v_chave := 'PD-HUB-HUB-' || c.numero;
  if exists (select 1 from public.omie_envio_contas ec join public.omie_envios e on e.id = ec.envio_id
              where ec.conta_id = c.id and e.estado = 'enviado') then
    raise exception 'A conta já está no Omie: cancele o envio antes.';
  end if;
  if p_excluir and exists (select 1 from public.omie_envio_contas ec where ec.conta_id = c.id) then
    raise exception 'A conta já passou pelo envio ao Omie e fica no histórico: não dá para excluir.';
  end if;
  select a.decisao into v_decisao from public.omie_aprovacoes a where a.chave = v_chave order by a.id desc limit 1;
  if v_decisao = 'aprovado' then raise exception 'A conta já foi aprovada: peça para devolverem antes de mudar.'; end if;
  return c;
end;
$$;

-- 6. Editar uma conta (uma parcela) do Hub.
create function public.editar_conta_do_hub(p_usuario uuid, p_id bigint, p_conta jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c public.contas_pagar_receber;
  d record;
begin
  c := public.conta_do_hub_para_mudar(p_usuario, p_id, false);
  select * into d from public.dados_da_conta_do_hub(p_conta);
  update public.contas_pagar_receber x
     set cliente_fornecedor = d.fornecedor, tipo_cliente_fornecedor = d.tipo, historico = d.descricao,
         numero_documento = d.documento, grupo_receita_despesa = d.codigo, nome_grupo_receita_despesa = d.nome_do_item,
         debito_valor = d.valor, data_vencimento = d.vencimento, data_inclusao = d.competencia,
         mes = to_char(d.competencia, 'YYYY-MM'), atualizado_em = now()
   where x.id = c.id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'conta_editada', 'contas_pagar_receber', c.id::text,
          jsonb_build_object('numero', c.numero, 'lancamento', c.lancamento,
                             'antes', jsonb_build_object('fornecedor', c.cliente_fornecedor, 'tipo', c.tipo_cliente_fornecedor,
                                                         'descricao', c.historico, 'documento', c.numero_documento,
                                                         'item', c.grupo_receita_despesa, 'valor', c.debito_valor::text,
                                                         'vencimento', c.data_vencimento, 'competencia', c.data_inclusao),
                             'depois', jsonb_build_object('fornecedor', d.fornecedor, 'tipo', d.tipo, 'descricao', d.descricao,
                                                          'documento', d.documento, 'item', d.codigo, 'valor', d.valor::text,
                                                          'vencimento', d.vencimento, 'competencia', d.competencia)));
end;
$$;

-- 7. Excluir de verdade: a conta nunca foi ao Omie, então não há título a cancelar. O que ela era fica na auditoria.
create function public.excluir_conta_do_hub(p_usuario uuid, p_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c public.contas_pagar_receber;
begin
  c := public.conta_do_hub_para_mudar(p_usuario, p_id, true);
  delete from public.contas_pagar_receber x where x.id = c.id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'conta_excluida', 'contas_pagar_receber', c.id::text,
          jsonb_build_object('numero', c.numero, 'lancamento', c.lancamento, 'parcela', c.parcela, 'parcelas', c.parcelas,
                             'fornecedor', c.cliente_fornecedor, 'tipo', c.tipo_cliente_fornecedor, 'descricao', c.historico,
                             'documento', c.numero_documento, 'item', c.grupo_receita_despesa, 'valor', c.debito_valor::text,
                             'vencimento', c.data_vencimento, 'competencia', c.data_inclusao));
end;
$$;

-- 8. Aprovar: igual a 20261221224839, mais a separação de funções do ADR-0008 (quem lançou a conta não a aprova).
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

    select * into v_ultima from public.omie_aprovacoes a where a.chave = t.chave order by a.id desc limit 1;
    continue when v_ultima.id is not null and v_ultima.decisao = p_decisao and v_ultima.origem = t.origem
                  and v_ultima.motivo is not distinct from v_motivo;

    insert into public.omie_aprovacoes (chave, decisao, origem, motivo, usuario_id)
    values (t.chave, p_decisao, t.origem, v_motivo, p_usuario);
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

-- 9. Acesso só pelo servidor.
revoke execute on function public.opcoes_da_conta_do_hub() from public, anon, authenticated;
revoke execute on function public.dados_da_conta_do_hub(jsonb) from public, anon, authenticated;
revoke execute on function public.lancar_conta_do_hub(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.conta_do_hub_para_mudar(uuid, bigint, boolean) from public, anon, authenticated;
revoke execute on function public.editar_conta_do_hub(uuid, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.excluir_conta_do_hub(uuid, bigint) from public, anon, authenticated;
revoke execute on function public.registrar_aprovacoes_omie(text[], numeric[], text, text, uuid) from public, anon, authenticated;
grant execute on function public.opcoes_da_conta_do_hub() to service_role;
grant execute on function public.dados_da_conta_do_hub(jsonb) to service_role;
grant execute on function public.lancar_conta_do_hub(uuid, jsonb) to service_role;
grant execute on function public.conta_do_hub_para_mudar(uuid, bigint, boolean) to service_role;
grant execute on function public.editar_conta_do_hub(uuid, bigint, jsonb) to service_role;
grant execute on function public.excluir_conta_do_hub(uuid, bigint) to service_role;
grant execute on function public.registrar_aprovacoes_omie(text[], numeric[], text, text, uuid) to service_role;
