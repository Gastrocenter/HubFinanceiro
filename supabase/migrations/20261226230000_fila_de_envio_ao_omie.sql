-- Issue 57, ADR-0010: a fila de envio ao Omie. O envio em massa (pedido por uma pessoa) e o automático (pedido pelo
-- sistema) entram na mesma fila; o agendamento `enviar-omie` manda em lotes. O que pode ir continua decidido por
-- `titulos_do_omie` (bloqueios, aprovação, chave do app): aqui só fica quem está na vez.

-- 1. A chave do automático, por app. Nasce desligada. Só contas a receber: a de contas a pagar depende da aprovação do
--    pagamento no Omie (segunda entrega do ADR-0010).
alter table public.omie_apps add column envio_automatico_receber boolean not null default false;

-- 2. Um pedido por título. `origem` é o título como estava quando entrou na fila: se mudou até a vez dele, não vai.
create table public.omie_fila_de_envio (
  chave text primary key check (chave ~ '^(PD|HUB)-[A-Z0-9_-]+$' and length(chave) <= 60),
  app text not null references public.omie_apps (codigo) on delete restrict,
  natureza text not null check (natureza in ('pagar', 'receber')),
  origem jsonb not null,
  automatico boolean not null,
  pedido_por uuid,
  -- descartado: não podia mais ir (mudou, foi bloqueado ou o envio foi desligado). falhou: o Omie recusou três vezes.
  estado text not null default 'pendente' check (estado in ('pendente', 'executando', 'enviado', 'falhou', 'descartado')),
  tentativas integer not null default 0,
  motivo text,
  posse_ate timestamptz,
  disponivel_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- O pedido de uma pessoa diz quem pediu; o automático não tem pessoa.
  check (automatico = (pedido_por is null))
);

create index omie_fila_de_envio_vez_idx on public.omie_fila_de_envio (disponivel_em, criado_em)
  where estado in ('pendente', 'executando');
create index omie_fila_de_envio_app_idx on public.omie_fila_de_envio (app);

alter table public.omie_fila_de_envio enable row level security;
alter table public.omie_fila_de_envio force row level security;
revoke all on public.omie_fila_de_envio from public, anon, authenticated;
grant select, insert, update, delete on public.omie_fila_de_envio to service_role;

-- 3. Ligar e desligar o automático. Desligar tira da fila o que o automático pediu e ainda não foi.
create function public.definir_envio_automatico(p_app text, p_ligado boolean, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  a public.omie_apps;
begin
  if p_ligado is null then raise exception 'Diga se o automático fica ligado ou desligado.'; end if;
  select * into a from public.omie_apps o where o.codigo = p_app for update;
  if not found then raise exception 'App do Omie inexistente: %.', coalesce(p_app, 'null'); end if;
  if a.envio_automatico_receber = p_ligado then return false; end if;
  if p_ligado and not a.envio_ligado then raise exception 'Ligue primeiro o envio deste app.'; end if;
  -- Sem o corte, a conta já recebida no ProDoctor não entra na fila, e o Omie ficaria incompleto.
  if p_ligado and a.data_de_corte is null then raise exception 'Defina primeiro a data de corte deste app.'; end if;

  update public.omie_apps set envio_automatico_receber = p_ligado where codigo = p_app;
  if not p_ligado then
    update public.omie_fila_de_envio
       set estado = 'descartado', motivo = 'O envio automático foi desligado.', atualizado_em = now()
     where app = p_app and automatico and estado = 'pendente';
  end if;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, case when p_ligado then 'envio_automatico_ligado' else 'envio_automatico_desligado' end, 'omie_apps', p_app,
          jsonb_build_object('app', p_app, 'natureza', 'receber'));
  return true;
end;
$$;

-- 4. O que o automático pediria agora: conta a receber nova, pronta, de app com o automático ligado. Fica de fora o que
--    já está na vez e o que o Omie recusou três vezes sem nada ter mudado: aí uma pessoa corrige e envia. A que mudou no
--    ProDoctor depois de enviada também fica de fora: é pendência na Conferência.
create function public.enfileirar_envio_automatico()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_novos integer;
begin
  if not exists (select 1 from public.omie_apps a where a.envio_ligado and a.envio_automatico_receber) then return 0; end if;
  -- Espera a sincronização das contas do ProDoctor terminar.
  if exists (select 1 from public.sync_jobs j
              where j.rota = '/api/v1/Exportacoes/ContasPagarReceber' and j.estado in ('pendente', 'executando')) then
    return 0;
  end if;

  insert into public.omie_fila_de_envio as f (chave, app, natureza, origem, automatico)
  select t.chave, t.app, t.natureza, t.origem, true
    from public.fila_do_omie() t
    join public.omie_apps a on a.codigo = t.app and a.envio_ligado and a.envio_automatico_receber
   where t.natureza = 'receber' and t.tipo = 'conta' and t.situacao in ('nova', 'erro') and cardinality(t.bloqueios) = 0
  on conflict (chave) do update
     set app = excluded.app, natureza = excluded.natureza, origem = excluded.origem, automatico = true, pedido_por = null,
         estado = 'pendente', tentativas = 0, motivo = null, posse_ate = null, disponivel_em = now(), atualizado_em = now()
   where f.estado not in ('pendente', 'executando')
     and not (f.estado = 'falhou' and f.origem = excluded.origem);
  get diagnostics v_novos = row_count;
  return v_novos;
end;
$$;

-- 5. O envio em massa: todos os títulos prontos de uma natureza, numa unidade ou em todas. A pessoa confirmou uma
--    quantidade e um total: se o banco diz outros, recusa tudo. O repasse fica fora (vai pela tela dele).
create function public.enfileirar_envio_em_massa(p_natureza text, p_aba text, p_titulos integer, p_total numeric, p_usuario uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_titulos integer;
  v_total numeric;
  v_novos integer;
begin
  if p_natureza is null or p_natureza not in ('pagar', 'receber') or p_aba is null or p_aba not in ('todas', 'stella', 'sabin')
     or p_usuario is null then
    raise exception 'Pedido inválido.';
  end if;

  with prontos as materialized (
    select t.chave, t.app, t.natureza, t.origem, t.valor
      from public.fila_do_omie() t
     where t.natureza = p_natureza and t.tipo <> 'repasse' and t.situacao in ('nova', 'erro')
       and cardinality(t.bloqueios) = 0 and t.envio_ligado and (p_aba = 'todas' or t.unidade = p_aba)
  ),
  conferencia as materialized (
    select count(*)::integer as titulos, coalesce(sum(valor), 0) as total from prontos
  ),
  gravados as (
    insert into public.omie_fila_de_envio as f (chave, app, natureza, origem, automatico, pedido_por)
    select p.chave, p.app, p.natureza, p.origem, false, p_usuario
      from prontos p cross join conferencia c
     where c.titulos = p_titulos and c.total = p_total
    on conflict (chave) do update
       set app = excluded.app, natureza = excluded.natureza, origem = excluded.origem, automatico = false,
           pedido_por = excluded.pedido_por, estado = 'pendente', tentativas = 0, motivo = null, posse_ate = null,
           disponivel_em = now(), atualizado_em = now()
     where f.estado <> 'executando'
    returning 1
  )
  select c.titulos, c.total, (select count(*) from gravados) into v_titulos, v_total, v_novos from conferencia c;

  if v_titulos is distinct from p_titulos or v_total is distinct from p_total then
    raise exception 'As contas prontas mudaram desde que a confirmação abriu. Abra de novo e confira.';
  end if;
  if v_titulos = 0 then raise exception 'Nenhuma conta pronta para enviar.'; end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'envio_em_massa_pedido', 'omie_fila_de_envio', p_natureza,
          jsonb_build_object('natureza', p_natureza, 'unidade', p_aba, 'titulos', v_titulos, 'total', v_total::text));
  return v_novos;
end;
$$;

-- 6. Pega o próximo lote, de um pedido só (a mesma pessoa, ou o automático), com posse. Quem parou no meio volta à fila
--    quando a posse vence; na terceira vez, falha.
create function public.reivindicar_envios(p_limite integer, p_posse_segundos integer)
returns table (chave text, origem jsonb, pedido_por uuid)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.omie_fila_de_envio f
     set estado = 'falhou', motivo = coalesce(f.motivo, 'O envio parou no meio três vezes.'), posse_ate = null, atualizado_em = now()
   where f.estado = 'executando' and f.posse_ate < now() and f.tentativas >= 3;

  return query
  with na_vez as (
    select f.chave, f.pedido_por, f.criado_em
      from public.omie_fila_de_envio f
     where (f.estado = 'pendente' and f.disponivel_em <= now()) or (f.estado = 'executando' and f.posse_ate < now())
  ),
  primeiro as (
    select n.pedido_por from na_vez n order by n.criado_em, n.chave limit 1
  ),
  lote as (
    select f.chave
      from public.omie_fila_de_envio f
      join primeiro p on f.pedido_por is not distinct from p.pedido_por
     where (f.estado = 'pendente' and f.disponivel_em <= now()) or (f.estado = 'executando' and f.posse_ate < now())
     order by f.criado_em, f.chave
     limit least(greatest(p_limite, 1), 100)
       for update of f skip locked
  )
  update public.omie_fila_de_envio f
     set estado = 'executando', tentativas = f.tentativas + 1, posse_ate = now() + make_interval(secs => p_posse_segundos),
         atualizado_em = now()
    from lote l
   where f.chave = l.chave
  returning f.chave, f.origem, f.pedido_por;
end;
$$;

-- 7. O resultado de cada título do lote: enviado, erro (volta em 15 e 30 min; na terceira, falha) ou descartado.
create function public.concluir_envios(p_resultados jsonb)
returns void
language sql
set search_path = ''
as $$
  update public.omie_fila_de_envio f
     set estado = case r.resultado when 'enviado' then 'enviado'
                                   when 'descartado' then 'descartado'
                                   else case when f.tentativas >= 3 then 'falhou' else 'pendente' end end,
         motivo = left(r.motivo, 2000),
         posse_ate = null,
         disponivel_em = case when r.resultado = 'erro' then now() + make_interval(mins => 15 * f.tentativas) else f.disponivel_em end,
         atualizado_em = now()
    from jsonb_to_recordset(p_resultados) as r (chave text, resultado text, motivo text)
   where f.chave = r.chave and f.estado = 'executando' and r.resultado in ('enviado', 'erro', 'descartado');
$$;

-- 8. Fechado ao navegador (ADR-0002).
revoke execute on function public.definir_envio_automatico(text, boolean, uuid) from public, anon, authenticated;
revoke execute on function public.enfileirar_envio_automatico() from public, anon, authenticated;
revoke execute on function public.enfileirar_envio_em_massa(text, text, integer, numeric, uuid) from public, anon, authenticated;
revoke execute on function public.reivindicar_envios(integer, integer) from public, anon, authenticated;
revoke execute on function public.concluir_envios(jsonb) from public, anon, authenticated;
grant execute on function public.definir_envio_automatico(text, boolean, uuid) to service_role;
grant execute on function public.enfileirar_envio_automatico() to service_role;
grant execute on function public.enfileirar_envio_em_massa(text, text, integer, numeric, uuid) to service_role;
grant execute on function public.reivindicar_envios(integer, integer) to service_role;
grant execute on function public.concluir_envios(jsonb) to service_role;
