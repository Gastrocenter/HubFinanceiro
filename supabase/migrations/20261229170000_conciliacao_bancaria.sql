-- Issue 56 (ADR-0009): a conciliação bancária no Hub, com o extrato lido do Omie (ListarExtrato).
-- Decidido com o usuário em 26/12/2026: o extrato entra no Omie pela integração bancária do próprio Omie; cada linha do
-- extrato pareia com uma conta do Hub; linha sem par só vira pendência (o Hub não cria conta a partir dela).
--
-- Esta migration entra antes da integração ligada (decidido em 29/12/2026): tabelas, regras e tela prontas, sem extrato.
-- Conciliar fica só no Hub por enquanto; marcar no Omie (ConciliarLancCC) entra depois de testar com um caso real.
-- Tudo só pelo servidor: RLS ligado, sem policy, funções só para service_role.

-- 1. A resposta do Omie como veio (ADR-0002), uma por leitura de uma conta num período.
create table public.extrato_leituras (
  id bigint generated always as identity primary key,
  app text not null references public.omie_apps (codigo) on delete restrict,
  conta_corrente text not null check (conta_corrente <> ''),
  de date not null,
  ate date not null check (ate >= de),
  pedido jsonb not null,
  payload jsonb not null,
  -- Os saldos do cabeçalho, normalizados na gravação dos movimentos.
  saldo_anterior numeric,
  saldo_atual numeric,
  saldo_conciliado numeric,
  recebido_em timestamptz not null default now()
);
create index extrato_leituras_conta_idx on public.extrato_leituras (app, conta_corrente, recebido_em desc);
alter table public.extrato_leituras enable row level security;

-- 2. Cada movimento do extrato, idempotente pelo código do Omie dentro da conta: ler de novo atualiza, nunca duplica.
create table public.extrato_linhas (
  id bigint generated always as identity primary key,
  app text not null references public.omie_apps (codigo) on delete restrict,
  conta_corrente text not null,
  codigo_omie text not null check (codigo_omie <> ''),
  data date not null,
  -- Com sinal: entrada positiva, saída negativa.
  valor numeric not null,
  historico text not null,
  documento text,
  natureza text,
  categoria text,
  origem text,
  situacao text,
  conciliado_no_omie_em date,
  dados jsonb not null,
  ultima_leitura bigint not null references public.extrato_leituras (id) on delete restrict,
  primeira_leitura_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (app, conta_corrente, codigo_omie)
);
create index extrato_linhas_periodo_idx on public.extrato_linhas (app, conta_corrente, data);
create index extrato_linhas_ultima_leitura_idx on public.extrato_linhas (ultima_leitura);
alter table public.extrato_linhas enable row level security;

-- 3. O que a pessoa decidiu sobre a linha: conciliada com uma conta, ou ignorada com motivo. Sem registro, pendente.
--    Uma conta concilia com uma linha só. Desfazer apaga o registro e fica na auditoria.
create table public.conciliacoes (
  linha_id bigint primary key references public.extrato_linhas (id) on delete restrict,
  estado text not null check (estado in ('conciliada', 'ignorada')),
  conta_id bigint references public.contas_pagar_receber (id) on delete restrict,
  motivo text,
  -- Marcar no Omie: pendente até a escrita (ConciliarLancCC) ser ligada.
  no_omie text not null default 'pendente' check (no_omie in ('pendente', 'marcada')),
  por uuid references auth.users (id) on delete set null,
  em timestamptz not null default now(),
  check ((estado = 'conciliada') = (conta_id is not null)),
  check (estado <> 'ignorada' or nullif(btrim(motivo), '') is not null)
);
create unique index conciliacoes_conta_unica_idx on public.conciliacoes (conta_id) where conta_id is not null;
create index conciliacoes_por_idx on public.conciliacoes (por);
alter table public.conciliacoes enable row level security;

-- 4. Qual conta do ProDoctor ("conta" da conta a pagar/receber) é cada conta corrente do Omie. Vazio por enquanto: sem
--    ligação, os candidatos são todas as contas das unidades do app.
create table public.conta_corrente_do_prodoctor (
  app text not null references public.omie_apps (codigo) on delete restrict,
  conta_corrente text not null,
  conta_do_prodoctor text not null check (btrim(conta_do_prodoctor) <> ''),
  criado_em timestamptz not null default now(),
  primary key (app, conta_corrente, conta_do_prodoctor)
);
alter table public.conta_corrente_do_prodoctor enable row level security;

-- 5. Grava os movimentos de uma leitura. Idempotente. Uma linha já conciliada que mudou de valor ou de sentido vira
--    pendência, e a conciliação é desfeita: o par deixou de valer.
create function public.gravar_extrato(p_leitura_id bigint, p_saldos jsonb, p_movimentos jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_leitura public.extrato_leituras;
  v_n integer;
begin
  select * into v_leitura from public.extrato_leituras where id = p_leitura_id;
  if not found then raise exception 'leitura % não existe', p_leitura_id; end if;

  update public.extrato_leituras
     set saldo_anterior = (p_saldos ->> 'saldo_anterior')::numeric,
         saldo_atual = (p_saldos ->> 'saldo_atual')::numeric,
         saldo_conciliado = (p_saldos ->> 'saldo_conciliado')::numeric
   where id = p_leitura_id;

  with novos as (
    select x.* from jsonb_to_recordset(p_movimentos) as x(codigo_omie text, data date, valor numeric, historico text,
      documento text, natureza text, categoria text, origem text, situacao text, conciliado_no_omie_em date, dados jsonb)
  ),
  mudaram as (
    select l.id, l.valor as antes, n.valor as depois
      from novos n
      join public.extrato_linhas l
        on l.app = v_leitura.app and l.conta_corrente = v_leitura.conta_corrente and l.codigo_omie = n.codigo_omie
      join public.conciliacoes c on c.linha_id = l.id and c.estado = 'conciliada'
     where l.valor <> n.valor
  ),
  desfeitas as (
    delete from public.conciliacoes c using mudaram m where c.linha_id = m.id
    returning c.linha_id, c.conta_id, m.antes, m.depois
  ),
  auditadas as (
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    select null, 'conciliacao_desfeita_pelo_extrato', 'extrato_linhas', d.linha_id::text,
           jsonb_build_object('conta_id', d.conta_id, 'valor_antes', d.antes::text, 'valor_depois', d.depois::text)
      from desfeitas d
    returning 1
  ),
  gravadas as (
    insert into public.extrato_linhas as l (app, conta_corrente, codigo_omie, data, valor, historico, documento, natureza,
                                            categoria, origem, situacao, conciliado_no_omie_em, dados, ultima_leitura)
    select v_leitura.app, v_leitura.conta_corrente, n.codigo_omie, n.data, n.valor, coalesce(n.historico, 'Sem histórico'),
           n.documento, n.natureza, n.categoria, n.origem, n.situacao, n.conciliado_no_omie_em, coalesce(n.dados, '{}'),
           p_leitura_id
      from novos n
     where n.codigo_omie is not null and n.data is not null and n.valor is not null
    on conflict (app, conta_corrente, codigo_omie) do update
       set data = excluded.data, valor = excluded.valor, historico = excluded.historico, documento = excluded.documento,
           natureza = excluded.natureza, categoria = excluded.categoria, origem = excluded.origem,
           situacao = excluded.situacao, conciliado_no_omie_em = excluded.conciliado_no_omie_em, dados = excluded.dados,
           ultima_leitura = excluded.ultima_leitura, atualizado_em = now()
    returning 1
  )
  -- Toda CTE que escreve roda, mesmo sem ser lida: a auditoria das desfeitas entra junto.
  select count(*) from gravadas into v_n;
  return v_n;
end;
$$;

-- 6. As contas que podem ser par de uma conta corrente num período: das unidades do app, efetivadas (data da baixa) ou
--    em aberto (vencimento), ainda sem conciliação. Valor com sinal: a receber positiva, a pagar negativa.
create function public.candidatas_da_conciliacao(p_app text, p_conta_corrente text, p_de date, p_ate date)
returns table (id bigint, data date, valor numeric, nome text, descricao text, natureza text, efetivada boolean,
               conta text, numero text)
language sql
stable
set search_path = ''
as $$
  with ligadas as (
    select l.conta_do_prodoctor from public.conta_corrente_do_prodoctor l
     where l.app = p_app and l.conta_corrente = p_conta_corrente
  )
  select c.id, coalesce(c.data_efetivacao, c.data_vencimento) as data,
         case when c.natureza = 'pagar' then -c.valor else c.valor end as valor,
         coalesce(c.cliente_fornecedor, c.tipo_cliente_fornecedor, '') as nome, coalesce(c.item, '') as descricao,
         c.natureza, c.efetivada, c.conta, c.numero
    from public.contas_do_resultado('todas') c
    join public.omie_apps a on a.codigo = p_app and c.unidade = any (a.unidades)
   where not c.fora
     and c.valor is not null and c.valor <> 0
     and coalesce(c.data_efetivacao, c.data_vencimento) between p_de and p_ate
     and not exists (select 1 from public.conciliacoes k where k.conta_id = c.id)
     -- Com ligação, só as contas da mesma conta do ProDoctor e as sem conta (lançadas no Hub).
     and (not exists (select 1 from ligadas)
          or nullif(btrim(c.conta), '') is null
          or c.conta in (select conta_do_prodoctor from ligadas));
$$;

-- 7. Concilia uma linha com uma conta. O banco confere o que a tela já sugeriu: mesmo valor em centavos e mesmo sentido,
--    linha pendente, conta sem outra linha.
create function public.conciliar_linha(p_linha_id bigint, p_conta_id bigint, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_linha public.extrato_linhas;
  v_valor numeric;
begin
  select * into v_linha from public.extrato_linhas where id = p_linha_id for update;
  if not found then raise exception 'Linha do extrato não encontrada.'; end if;
  if exists (select 1 from public.conciliacoes where linha_id = p_linha_id) then
    raise exception 'Esta linha já foi conciliada ou ignorada. Atualize a tela.';
  end if;
  select case when c.natureza = 'pagar' then -c.valor else c.valor end into v_valor
    from public.contas_do_resultado('todas') c where c.id = p_conta_id and not c.fora;
  if v_valor is null then raise exception 'Conta não encontrada.'; end if;
  if round(v_valor, 2) <> round(v_linha.valor, 2) then
    raise exception 'O valor da conta (%) não é o da linha do extrato (%).', round(v_valor, 2), round(v_linha.valor, 2);
  end if;
  if exists (select 1 from public.conciliacoes where conta_id = p_conta_id) then
    raise exception 'Esta conta já está conciliada com outra linha do extrato.';
  end if;

  insert into public.conciliacoes (linha_id, estado, conta_id, por) values (p_linha_id, 'conciliada', p_conta_id, p_usuario);
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'linha_conciliada', 'extrato_linhas', p_linha_id::text,
          jsonb_build_object('conta_id', p_conta_id, 'valor', v_linha.valor::text, 'data', v_linha.data,
                             'app', v_linha.app, 'conta_corrente', v_linha.conta_corrente));
end;
$$;

-- 8. Aceita várias sugestões de uma vez. Cada par passa pelas mesmas conferências; o primeiro que falhar desfaz todos.
create function public.conciliar_linhas(p_pares jsonb, p_usuario uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_par record;
  v_n integer := 0;
begin
  for v_par in select * from jsonb_to_recordset(p_pares) as x(linha bigint, conta bigint) loop
    perform public.conciliar_linha(v_par.linha, v_par.conta, p_usuario);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create function public.ignorar_linha(p_linha_id bigint, p_motivo text, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if nullif(btrim(p_motivo), '') is null then raise exception 'Escreva o motivo antes de ignorar.'; end if;
  if not exists (select 1 from public.extrato_linhas where id = p_linha_id) then
    raise exception 'Linha do extrato não encontrada.';
  end if;
  insert into public.conciliacoes (linha_id, estado, motivo, por) values (p_linha_id, 'ignorada', btrim(p_motivo), p_usuario)
  on conflict (linha_id) do nothing;
  if not found then raise exception 'Esta linha já foi conciliada ou ignorada. Atualize a tela.'; end if;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'linha_ignorada', 'extrato_linhas', p_linha_id::text, jsonb_build_object('motivo', btrim(p_motivo)));
end;
$$;

-- Desfazer só enquanto não foi marcada no Omie; depois disso, desfazer passa pelo Omie (DesconciliarLancCC).
create function public.desfazer_conciliacao(p_linha_id bigint, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_c public.conciliacoes;
begin
  delete from public.conciliacoes where linha_id = p_linha_id and no_omie = 'pendente' returning * into v_c;
  if not found then raise exception 'Nada para desfazer nesta linha, ou ela já foi marcada no Omie.'; end if;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'conciliacao_desfeita', 'extrato_linhas', p_linha_id::text,
          jsonb_build_object('estado', v_c.estado, 'conta_id', v_c.conta_id, 'motivo', v_c.motivo));
end;
$$;

revoke all on table public.extrato_leituras, public.extrato_linhas, public.conciliacoes,
  public.conta_corrente_do_prodoctor from anon, authenticated;
revoke execute on function public.gravar_extrato(bigint, jsonb, jsonb),
  public.candidatas_da_conciliacao(text, text, date, date),
  public.conciliar_linha(bigint, bigint, uuid),
  public.conciliar_linhas(jsonb, uuid),
  public.ignorar_linha(bigint, text, uuid),
  public.desfazer_conciliacao(bigint, uuid)
  from public, anon, authenticated;
grant execute on function public.gravar_extrato(bigint, jsonb, jsonb),
  public.candidatas_da_conciliacao(text, text, date, date),
  public.conciliar_linha(bigint, bigint, uuid),
  public.conciliar_linhas(jsonb, uuid),
  public.ignorar_linha(bigint, text, uuid),
  public.desfazer_conciliacao(bigint, uuid)
  to service_role;
