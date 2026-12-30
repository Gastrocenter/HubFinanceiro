-- Issue 59: convênio que não é de nenhuma unidade (por exemplo, o que paga direto ao médico) pode ser marcado "Não se
-- aplica" em Cadastros, e o aviso dele fecha. Convênio inativo no ProDoctor também deixa de avisar. Nada disso muda
-- receita nem repasse: sem unidade, o convênio continua aparecendo só em Todas.

alter table public.convenios
  add column unidade_nao_se_aplica boolean not null default false,
  add constraint convenios_unidade_ou_nao_se_aplica check (not (unidade_nao_se_aplica and unidade is not null));

-- Igual à versão de 20261201022412_unidade_do_convenio.sql, menos o inativo e o marcado "Não se aplica". Roda a cada
-- sincronização: convênio que volta a ficar ativo sem unidade volta a avisar.
create or replace function public.conferir_convenios_sem_unidade()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_novas integer;
  v_resolvidas integer;
begin
  perform pg_advisory_xact_lock(hashtext('conferir_convenios_sem_unidade'));

  with sem_unidade as (
    select d.empresa, d.codigo_origem, d.nome_origem, c.id as convenio_id
      from public.de_para d join public.convenios c on c.id = d.convenio_id
     where d.tipo = 'convenio' and d.visto_na_ultima_sync and d.ativo
       and c.unidade is null and not c.unidade_nao_se_aplica
  ),
  novas as (
    insert into public.pendencias (tipo, empresa, referencia, descricao, detalhes)
    select 'convenio_sem_unidade', s.empresa, s.codigo_origem, 'Convênio sem unidade',
           jsonb_build_object('nome', s.nome_origem, 'convenio_id', s.convenio_id)
      from sem_unidade s
     where not exists (select 1 from public.pendencias p
                        where p.tipo = 'convenio_sem_unidade' and p.empresa = s.empresa
                          and p.referencia = s.codigo_origem and p.estado = 'aberta')
    returning 1
  ),
  resolvidas as (
    update public.pendencias p
       set estado = 'resolvida', resolvido_em = now()
     where p.tipo = 'convenio_sem_unidade' and p.estado = 'aberta'
       and not exists (select 1 from sem_unidade s where s.empresa = p.empresa and s.codigo_origem = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;

  if v_novas + v_resolvidas > 0 then
    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('convenios_sem_unidade_conferidos', 'pendencias', 'convenio_sem_unidade',
            jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas));
  end if;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- Igual à versão de 20261201022412_unidade_do_convenio.sql, e escolher a unidade desfaz o "Não se aplica". Sem unidade
-- (p_unidade nulo) também o desfaz: o convênio volta a avisar.
create or replace function public.definir_unidade_do_convenio(p_de_para_id bigint, p_unidade text, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.de_para;
  v_antes text;
  v_nao_se_aplicava boolean;
begin
  if p_unidade is not null and p_unidade not in ('stella', 'sabin') then
    raise exception 'unidade inválida: %', p_unidade;
  end if;
  select * into v from public.de_para where id = p_de_para_id for update;
  if not found or v.tipo <> 'convenio' then
    raise exception 'convênio % não existe', p_de_para_id;
  end if;

  select unidade, unidade_nao_se_aplica into v_antes, v_nao_se_aplicava
    from public.convenios where id = v.convenio_id for update;
  if v_antes is not distinct from p_unidade and not v_nao_se_aplicava then
    return;
  end if;
  update public.convenios set unidade = p_unidade, unidade_nao_se_aplica = false where id = v.convenio_id;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'unidade_do_convenio_alterada', 'convenio', v.codigo_origem,
          jsonb_build_object('empresa', v.empresa, 'nome', v.nome_origem,
                             'antes', case when v_nao_se_aplicava then 'nao_se_aplica' else v_antes end, 'depois', p_unidade));

  perform public.conferir_convenios_sem_unidade();
end;
$$;

-- Marca "Não se aplica" em um ou vários convênios de uma vez. Só vale para quem está sem unidade: tirar a unidade de um
-- convênio muda em que aba entra o dinheiro dele, e isso continua um por um. Devolve quantos marcou.
create function public.marcar_convenios_sem_unidade(p_de_para_ids bigint[], p_usuario uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v record;
  v_marcados integer := 0;
begin
  for v in
    select d.empresa, d.codigo_origem, d.nome_origem, c.id
      from public.de_para d join public.convenios c on c.id = d.convenio_id
     where d.id = any (p_de_para_ids) and d.tipo = 'convenio' and c.unidade is null and not c.unidade_nao_se_aplica
     order by c.id
       for update of c
  loop
    update public.convenios set unidade_nao_se_aplica = true where id = v.id;
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_usuario, 'unidade_do_convenio_alterada', 'convenio', v.codigo_origem,
            jsonb_build_object('empresa', v.empresa, 'nome', v.nome_origem, 'antes', null, 'depois', 'nao_se_aplica'));
    v_marcados := v_marcados + 1;
  end loop;

  perform public.conferir_convenios_sem_unidade();
  return v_marcados;
end;
$$;

revoke execute on function public.marcar_convenios_sem_unidade(bigint[], uuid) from public, anon, authenticated;
grant execute on function public.marcar_convenios_sem_unidade(bigint[], uuid) to service_role;

-- Fecha já os avisos dos inativos.
select public.conferir_convenios_sem_unidade();
