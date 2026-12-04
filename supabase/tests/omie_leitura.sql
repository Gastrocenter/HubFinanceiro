-- Issue 24: fila do Omie e marcação de ausentes. Roda numa transação que termina em TESTE_OK (tudo volta).
do $$
declare
  v_completa bigint;
  v_parcial bigint;
  v_job public.omie_jobs;
  v_qtd integer;
begin
  insert into public.omie_jobs (app, tipo, modo, completa, chave_idempotencia)
  values ('stella', 'categoria', 'listar', true, 'teste:completa') returning id into v_completa;
  insert into public.omie_jobs (app, tipo, modo, completa, chave_idempotencia)
  values ('stella', 'conta_pagar', 'listar', false, 'teste:parcial') returning id into v_parcial;

  -- Duas categorias: uma vista por este job, outra de uma leitura anterior.
  insert into public.omie_registros (app, tipo, codigo_omie, dados, ultimo_job) values
    ('stella', 'categoria', '1.01', '{}', v_completa),
    ('stella', 'categoria', '1.02', '{}', null),
    ('sabin', 'categoria', '1.02', '{}', null);

  v_qtd := public.marcar_ausentes_omie(v_completa);
  if v_qtd <> 1 then raise exception 'esperava 1 ausente, veio %', v_qtd; end if;
  if not (select excluido from public.omie_registros where app = 'stella' and codigo_omie = '1.02') then
    raise exception 'a ausente não foi marcada';
  end if;
  if (select excluido from public.omie_registros where app = 'sabin' and codigo_omie = '1.02') then
    raise exception 'marcou registro de outro app';
  end if;

  begin
    perform public.marcar_ausentes_omie(v_parcial);
    raise exception 'listagem parcial não pode marcar ausentes';
  exception when raise_exception then
    if sqlerrm not like '%não é uma listagem completa%' then raise; end if;
  end;

  -- Erro passageiro volta à fila com espera; o 5º vira falha.
  select * into v_job from public.reivindicar_job_omie(60) where id = v_completa;
  perform public.registrar_erro_job_omie(v_completa, 'Too Many Requests', false);
  select * into v_job from public.omie_jobs where id = v_completa;
  if v_job.estado <> 'pendente' or v_job.disponivel_em <= now() then raise exception 'passageiro não esperou: %', v_job.estado; end if;
  update public.omie_jobs set tentativas = 4 where id = v_completa;
  perform public.registrar_erro_job_omie(v_completa, 'x', false);
  if (select estado from public.omie_jobs where id = v_completa) <> 'falhou' then raise exception 'a 5ª tentativa não falhou'; end if;

  -- Data de corte só no dia 1º.
  begin
    update public.omie_apps set data_de_corte = '2027-01-15' where codigo = 'stella';
    raise exception 'aceitou corte fora do dia 1º';
  exception when check_violation then null;
  end;

  raise exception 'TESTE_OK';
end $$;
