-- Issue 24: conector de leitura do Omie (ADR-0003 e ADR-0006). Só leitura: nada é escrito no Omie.
-- Mesmo caminho do ProDoctor (ADR-0002): fila com posse, resposta bruta guardada antes de normalizar, e o
-- registro normalizado idempotente pela chave do Omie. Tudo só pelo servidor.

-- Um app do Omie por CNPJ. A credencial fica na Vercel: OMIE_<CODIGO>_APP_KEY e OMIE_<CODIGO>_APP_SECRET.
create table public.omie_apps (
  codigo text primary key check (codigo ~ '^[a-z][a-z0-9_]*$'),
  nome text not null,
  -- Abas do Hub que este app cobre. A TNI (raiz 3 do plano) já está dentro de "stella".
  unidades text[] not null default '{}' check (unidades <@ array['stella', 'sabin']),
  -- Sempre o primeiro dia de um mês (ADR-0006). Nulo enquanto a implantação não define.
  data_de_corte date check (data_de_corte is null or extract(day from data_de_corte) = 1),
  criado_em timestamptz not null default now()
);

insert into public.omie_apps (codigo, nome, unidades) values
  ('stella', 'Stella Central (com a TNI)', array['stella']),
  ('sabin', 'Albert Sabin', array['sabin']);

create table public.omie_jobs (
  id bigint generated always as identity primary key,
  app text not null references public.omie_apps (codigo),
  tipo text not null check (tipo in ('categoria', 'departamento', 'cliente', 'conta_corrente', 'conta_pagar', 'conta_receber', 'movimento')),
  -- listar: todas as páginas, com ou sem filtro de alteração; consultar: um registro, pedido por um webhook.
  modo text not null check (modo in ('listar', 'consultar')),
  filtro jsonb not null default '{}'::jsonb,
  -- Listagem sem filtro: quem não aparece nela saiu do Omie.
  completa boolean not null default false,
  chave_idempotencia text not null unique,
  estado public.estado_job not null default 'pendente',
  proxima_pagina integer not null default 1 check (proxima_pagina >= 1),
  tentativas integer not null default 0,
  ultimo_erro text,
  posse_ate timestamptz,
  disponivel_em timestamptz,
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  concluido_em timestamptz,
  atualizado_em timestamptz not null default now()
);

create index omie_jobs_fila_idx on public.omie_jobs (criado_em, id) where estado in ('pendente', 'executando');
create index omie_jobs_ultima_idx on public.omie_jobs (app, tipo, concluido_em desc) where estado = 'concluido';

create table public.omie_payload_bruto (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.omie_jobs (id) on delete restrict,
  app text not null,
  tipo text not null,
  pedido jsonb not null,
  pagina integer not null check (pagina >= 1),
  payload jsonb not null,
  recebido_em timestamptz not null default now(),
  unique (job_id, pagina)
);

-- O webhook só avisa (ADR-0006). O aviso fica guardado como chegou, antes de virar job.
create table public.omie_webhook_eventos (
  id bigint generated always as identity primary key,
  mensagem_id text unique,
  app text references public.omie_apps (codigo),
  topico text,
  payload jsonb not null,
  job_id bigint references public.omie_jobs (id),
  recebido_em timestamptz not null default now()
);

-- O registro como o Omie mostra hoje: uma linha por (app, tipo, código do Omie), atualizada a cada leitura.
create table public.omie_registros (
  app text not null references public.omie_apps (codigo),
  tipo text not null check (tipo in ('categoria', 'departamento', 'cliente', 'conta_corrente', 'conta_pagar', 'conta_receber')),
  codigo_omie text not null,
  codigo_integracao text,
  descricao text,
  alterado_no_omie timestamptz,
  dados jsonb not null,
  excluido boolean not null default false,
  ultimo_job bigint references public.omie_jobs (id),
  primeira_leitura timestamptz not null default now(),
  ultima_leitura timestamptz not null default now(),
  primary key (app, tipo, codigo_omie)
);

create index omie_registros_integracao_idx on public.omie_registros (app, tipo, codigo_integracao) where codigo_integracao is not null;

-- Mesma fila do ProDoctor, separada: a posse por SKIP LOCKED e a espera de 5, 10, 20 e 40 min entre tentativas.
create function public.reivindicar_job_omie(p_posse_segundos integer default 360)
returns setof public.omie_jobs
language sql
set search_path = ''
as $$
  update public.omie_jobs as j
     set estado = 'executando',
         posse_ate = now() + make_interval(secs => p_posse_segundos),
         iniciado_em = coalesce(j.iniciado_em, now()),
         atualizado_em = now()
   where j.id = (
     select id from public.omie_jobs
      where (estado = 'pendente' and (disponivel_em is null or disponivel_em <= now()))
         or (estado = 'executando' and posse_ate < now())
      order by criado_em, id
      for update skip locked
      limit 1)
  returning j.*;
$$;

create function public.registrar_erro_job_omie(p_id bigint, p_mensagem text, p_definitivo boolean)
returns void
language sql
set search_path = ''
as $$
  update public.omie_jobs
     set tentativas = tentativas + 1,
         ultimo_erro = left(p_mensagem, 2000),
         estado = case when p_definitivo or tentativas + 1 >= 5 then 'falhou'::public.estado_job else 'pendente'::public.estado_job end,
         disponivel_em = case when p_definitivo or tentativas + 1 >= 5 then null
                              else now() + make_interval(mins => 5 * (2 ^ tentativas)::integer) end,
         posse_ate = null,
         atualizado_em = now()
   where id = p_id;
$$;

create function public.liberar_job_omie(p_id bigint)
returns void
language sql
set search_path = ''
as $$
  update public.omie_jobs
     set estado = 'pendente', posse_ate = null, atualizado_em = now()
   where id = p_id and estado = 'executando';
$$;

-- Fim de uma listagem completa: quem não foi visto por este job saiu do Omie. Devolve quantos.
create function public.marcar_ausentes_omie(p_job_id bigint)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_job public.omie_jobs;
  v_qtd integer;
begin
  select * into v_job from public.omie_jobs where id = p_job_id;
  if v_job.id is null or not v_job.completa or v_job.modo <> 'listar' then
    raise exception 'job % não é uma listagem completa', p_job_id;
  end if;
  update public.omie_registros
     set excluido = true, ultima_leitura = now()
   where app = v_job.app and tipo = v_job.tipo and not excluido
     and ultimo_job is distinct from p_job_id;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;

revoke execute on function public.reivindicar_job_omie(integer) from public, anon, authenticated;
revoke execute on function public.registrar_erro_job_omie(bigint, text, boolean) from public, anon, authenticated;
revoke execute on function public.liberar_job_omie(bigint) from public, anon, authenticated;
revoke execute on function public.marcar_ausentes_omie(bigint) from public, anon, authenticated;
grant execute on function public.reivindicar_job_omie(integer) to service_role;
grant execute on function public.registrar_erro_job_omie(bigint, text, boolean) to service_role;
grant execute on function public.liberar_job_omie(bigint) to service_role;
grant execute on function public.marcar_ausentes_omie(bigint) to service_role;

alter table public.omie_apps enable row level security;
alter table public.omie_apps force row level security;
alter table public.omie_jobs enable row level security;
alter table public.omie_jobs force row level security;
alter table public.omie_payload_bruto enable row level security;
alter table public.omie_payload_bruto force row level security;
alter table public.omie_webhook_eventos enable row level security;
alter table public.omie_webhook_eventos force row level security;
alter table public.omie_registros enable row level security;
alter table public.omie_registros force row level security;

revoke all on public.omie_apps from public, anon, authenticated;
revoke all on public.omie_jobs from public, anon, authenticated;
revoke all on public.omie_payload_bruto from public, anon, authenticated;
revoke all on public.omie_webhook_eventos from public, anon, authenticated;
revoke all on public.omie_registros from public, anon, authenticated;
revoke all on sequence public.omie_jobs_id_seq from public, anon, authenticated;
revoke all on sequence public.omie_payload_bruto_id_seq from public, anon, authenticated;
revoke all on sequence public.omie_webhook_eventos_id_seq from public, anon, authenticated;
