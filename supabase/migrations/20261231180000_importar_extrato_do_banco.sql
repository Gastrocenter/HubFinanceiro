-- Issue 56 (ADR-0009, alterado em 31/12/2026): importar o extrato em OFX ou CSV nas contas correntes fora da Omie.CASH.
-- O arquivo não é guardado: traz nome e CPF de quem pagou, em geral paciente (ADR-0005). O servidor lê, tira esses dados
-- e manda para cá só os movimentos novos. Desfazer uma importação apaga as linhas dela.

-- 1. De onde veio a leitura e quem importou.
alter table public.extrato_leituras
  add column fonte text not null default 'omie' check (fonte in ('omie', 'arquivo')),
  add column por uuid references auth.users (id) on delete set null;
create index extrato_leituras_por_idx on public.extrato_leituras (por) where por is not null;

-- 2. RLS forçado, como pede o padrão do projeto. Faltou em 20261229170000.
alter table public.extrato_leituras force row level security;
alter table public.extrato_linhas force row level security;
alter table public.conciliacoes force row level security;
alter table public.conta_corrente_do_prodoctor force row level security;

-- 3. Grava os movimentos novos de um arquivo. Ou entram todos, ou nenhum: se outra pessoa importou no meio, a tela confere
--    de novo o que falta.
create function public.importar_extrato(p_app text, p_conta_corrente text, p_formato text, p_de date, p_ate date,
                                        p_saldo numeric, p_movimentos jsonb, p_usuario uuid)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_leitura bigint;
  v_pedidas integer := jsonb_array_length(p_movimentos);
  v_gravadas integer;
begin
  if p_formato is null or p_formato not in ('ofx', 'csv') then raise exception 'Formato de extrato inválido.'; end if;
  if v_pedidas is null or v_pedidas = 0 then raise exception 'Não há movimento novo para importar.'; end if;
  if not exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'conta_corrente' and r.codigo_omie = p_conta_corrente and not r.excluido) then
    raise exception 'Conta corrente não encontrada. Atualize a tela.';
  end if;
  if public.conta_do_omie_cash(p_app, p_conta_corrente) then
    raise exception 'O extrato da Omie.CASH vem direto do Omie e não é importado por arquivo.';
  end if;

  -- Uma importação por vez em cada conta.
  perform pg_advisory_xact_lock(hashtextextended('extrato:' || p_app || ':' || p_conta_corrente, 0));
  -- As duas fontes na mesma conta dariam a mesma linha duas vezes.
  if exists (select 1 from public.extrato_leituras l
              where l.app = p_app and l.conta_corrente = p_conta_corrente and l.fonte = 'omie') then
    raise exception 'Esta conta já recebe o extrato pelo Omie. Importar o arquivo repetiria as linhas.';
  end if;

  insert into public.extrato_leituras (app, conta_corrente, de, ate, pedido, payload, saldo_atual, fonte, por)
  values (p_app, p_conta_corrente, p_de, p_ate, jsonb_build_object('formato', p_formato), '{}', p_saldo, 'arquivo', p_usuario)
  returning id into v_leitura;

  insert into public.extrato_linhas (app, conta_corrente, codigo_omie, data, valor, historico, documento, origem, dados, ultima_leitura)
  select p_app, p_conta_corrente, n.codigo, n.data, n.valor, n.historico, n.documento, p_formato, '{}', v_leitura
    from jsonb_to_recordset(p_movimentos) as n(codigo text, data date, valor numeric, historico text, documento text)
  on conflict (app, conta_corrente, codigo_omie) do nothing;
  get diagnostics v_gravadas = row_count;
  if v_gravadas <> v_pedidas then
    raise exception 'O extrato desta conta mudou enquanto você importava. Escolha o arquivo de novo.';
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'extrato_importado', 'extrato_leituras', v_leitura::text,
          jsonb_build_object('app', p_app, 'conta_corrente', p_conta_corrente, 'formato', p_formato, 'de', p_de, 'ate', p_ate,
                             'movimentos', v_gravadas));
  return v_leitura;
end;
$$;

-- 4. Desfaz uma importação (arquivo da conta errada). Recusa se alguma linha já foi conciliada ou ignorada.
create function public.desfazer_importacao(p_leitura_id bigint, p_usuario uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_leitura public.extrato_leituras;
  v_n integer;
begin
  select * into v_leitura from public.extrato_leituras where id = p_leitura_id and fonte = 'arquivo' for update;
  if not found then raise exception 'Esta importação não existe mais. Atualize a tela.'; end if;
  -- Trava as linhas: ninguém concilia uma enquanto ela é apagada.
  perform 1 from public.extrato_linhas where ultima_leitura = p_leitura_id for update;
  select count(*) into v_n from public.conciliacoes c join public.extrato_linhas l on l.id = c.linha_id
   where l.ultima_leitura = p_leitura_id;
  if v_n > 0 then
    raise exception 'Há linhas deste arquivo já conciliadas ou ignoradas (%). Desfaça essas antes.', v_n;
  end if;

  delete from public.extrato_linhas where ultima_leitura = p_leitura_id;
  get diagnostics v_n = row_count;
  delete from public.extrato_leituras where id = p_leitura_id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'importacao_do_extrato_desfeita', 'extrato_leituras', p_leitura_id::text,
          jsonb_build_object('app', v_leitura.app, 'conta_corrente', v_leitura.conta_corrente, 'de', v_leitura.de,
                             'ate', v_leitura.ate, 'movimentos', v_n));
  return v_n;
end;
$$;

revoke execute on function public.importar_extrato(text, text, text, date, date, numeric, jsonb, uuid),
  public.desfazer_importacao(bigint, uuid) from public, anon, authenticated;
grant execute on function public.importar_extrato(text, text, text, date, date, numeric, jsonb, uuid),
  public.desfazer_importacao(bigint, uuid) to service_role;
