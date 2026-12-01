-- Issue 13: a unidade (Stella Central ou Albert Sabin) vem do convênio. Todo procedimento chega do ProDoctor no local
-- Stella Central; o que separa a Sabin é o convênio, criado um por unidade com o sufixo no nome.

-- Nulo = sem unidade (ainda não se sabe): só aparece na aba Todas e vira pendência.
alter table public.convenios add column unidade text check (unidade in ('stella', 'sabin'));

-- Preenchimento inicial pelo nome, a mesma regra de unidadeDoConvenio (src/cadastros/unidade-do-convenio.ts), que é
-- quem decide os convênios novos na sincronização. "Sabin Sinai" fica em branco (decisão de 28/11/2026).
update public.convenios
   set unidade = case
     when nome ~* 'sabin\s*sinai' then null
     when nome ~* '(^|[^[:alpha:]])sabin($|[^[:alpha:]])' then 'sabin'
     else 'stella' end;

-- Igual à versão de 20261125235543_cadastros_e_de_para.sql; o convênio novo nasce com a unidade que a sincronização
-- leu do nome (campo `unidade` do item de `criar`, nulo quando não se sabe).
create or replace function public.aplicar_plano_de_cadastro(p_empresa text, p_tipo public.tipo_cadastro, p_plano jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r jsonb;
  v_id bigint;
  v_codigo text;
begin
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'criar', '[]'::jsonb)) loop
    v_codigo := r ->> 'codigoOrigem';
    -- Idempotente: se outra rodada já criou, não cria de novo.
    continue when exists (
      select 1 from public.de_para where empresa = p_empresa and tipo = p_tipo and codigo_origem = v_codigo);

    if p_tipo = 'unidade' then
      insert into public.unidades (nome) values (r ->> 'nome') returning id into v_id;
      insert into public.de_para (empresa, tipo, codigo_origem, nome_origem, ativo, unidade_id)
      values (p_empresa, p_tipo, v_codigo, r ->> 'nome', (r ->> 'ativo')::boolean, v_id);
    elsif p_tipo = 'profissional' then
      insert into public.profissionais (nome) values (r ->> 'nome') returning id into v_id;
      insert into public.de_para (empresa, tipo, codigo_origem, nome_origem, ativo, profissional_id)
      values (p_empresa, p_tipo, v_codigo, r ->> 'nome', (r ->> 'ativo')::boolean, v_id);
    else
      insert into public.convenios (nome, tipo_convenio, unidade)
      values (r ->> 'nome', (r ->> 'tipoConvenio')::integer, r ->> 'unidade') returning id into v_id;
      insert into public.de_para (empresa, tipo, codigo_origem, nome_origem, ativo, convenio_id)
      values (p_empresa, p_tipo, v_codigo, r ->> 'nome', (r ->> 'ativo')::boolean, v_id);
    end if;

    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('cadastro_criado', p_tipo::text, v_codigo,
            jsonb_strip_nulls(jsonb_build_object('empresa', p_empresa, 'nome', r ->> 'nome', 'unidade', r ->> 'unidade')));
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'atualizar', '[]'::jsonb)) loop
    update public.de_para
       set nome_origem = coalesce(r ->> 'nome', nome_origem),
           ativo = coalesce((r ->> 'ativo')::boolean, ativo),
           atualizado_em = now()
     where empresa = p_empresa and tipo = p_tipo and codigo_origem = r ->> 'codigoOrigem'
     returning coalesce(unidade_id, profissional_id, convenio_id) into v_id;

    -- O nome da entidade do Hub acompanha o da origem. A unidade do convênio não: pode ter sido corrigida à mão.
    if r ? 'nome' then
      if p_tipo = 'unidade' then update public.unidades set nome = r ->> 'nome' where id = v_id;
      elsif p_tipo = 'profissional' then update public.profissionais set nome = r ->> 'nome' where id = v_id;
      else update public.convenios set nome = r ->> 'nome' where id = v_id;
      end if;
    end if;

    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('cadastro_alterado', p_tipo::text, r ->> 'codigoOrigem', jsonb_build_object('empresa', p_empresa) || (r - 'codigoOrigem'));
  end loop;

  update public.de_para set visto_na_ultima_sync = false, atualizado_em = now()
   where empresa = p_empresa and tipo = p_tipo
     and codigo_origem in (select jsonb_array_elements_text(coalesce(p_plano -> 'sumiram', '[]'::jsonb)));
  insert into public.auditoria (acao, entidade, entidade_id, detalhes)
  select 'cadastro_sumiu', p_tipo::text, c, jsonb_build_object('empresa', p_empresa)
    from jsonb_array_elements_text(coalesce(p_plano -> 'sumiram', '[]'::jsonb)) as c;

  update public.de_para set visto_na_ultima_sync = true, atualizado_em = now()
   where empresa = p_empresa and tipo = p_tipo
     and codigo_origem in (select jsonb_array_elements_text(coalesce(p_plano -> 'voltaram', '[]'::jsonb)));
  insert into public.auditoria (acao, entidade, entidade_id, detalhes)
  select 'cadastro_voltou', p_tipo::text, c, jsonb_build_object('empresa', p_empresa)
    from jsonb_array_elements_text(coalesce(p_plano -> 'voltaram', '[]'::jsonb)) as c;
end;
$$;

-- Convênio sem unidade vira pendência "a revisar", uma por convênio do de-para visto na última sincronização; fecha
-- sozinha quando ganha unidade ou some do ProDoctor (como item_sem_categoria, issue 11 D-5). Idempotente. Chamada
-- no fim da sincronização de convênios e depois de editar a unidade. Devolve quantas abriu e quantas resolveu.
create function public.conferir_convenios_sem_unidade()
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
     where d.tipo = 'convenio' and d.visto_na_ultima_sync and c.unidade is null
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

-- Corrige a unidade de um convênio em Cadastros → Convênios (admin e financeiro, checado no servidor). Atômica e
-- auditada; fecha ou abre a pendência na mesma transação. p_unidade nulo = sem unidade.
create function public.definir_unidade_do_convenio(p_de_para_id bigint, p_unidade text, p_usuario uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.de_para;
  v_antes text;
begin
  if p_unidade is not null and p_unidade not in ('stella', 'sabin') then
    raise exception 'unidade inválida: %', p_unidade;
  end if;
  select * into v from public.de_para where id = p_de_para_id for update;
  if not found or v.tipo <> 'convenio' then
    raise exception 'convênio % não existe', p_de_para_id;
  end if;

  select unidade into v_antes from public.convenios where id = v.convenio_id for update;
  if v_antes is not distinct from p_unidade then
    return;
  end if;
  update public.convenios set unidade = p_unidade where id = v.convenio_id;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'unidade_do_convenio_alterada', 'convenio', v.codigo_origem,
          jsonb_build_object('empresa', v.empresa, 'nome', v.nome_origem, 'antes', v_antes, 'depois', p_unidade));

  perform public.conferir_convenios_sem_unidade();
end;
$$;

-- Igual à versão de 20261127102724_contas_filtradas_e_item_sem_categoria.sql, mais a recusa do convênio sem unidade:
-- como o item sem categoria, fecha escolhendo a unidade, não à mão.
create or replace function public.resolver_pendencia(p_id bigint, p_usuario uuid, p_justificativa text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.pendencias;
  v_justificativa text := btrim(coalesce(p_justificativa, ''));
begin
  if v_justificativa = '' then
    raise exception 'resolver pendência exige justificativa';
  end if;
  if length(v_justificativa) > 1000 then
    raise exception 'justificativa com mais de 1000 caracteres';
  end if;

  select * into v from public.pendencias where id = p_id for update;
  if not found then
    raise exception 'pendência % não existe', p_id;
  end if;
  if v.estado <> 'aberta' then
    raise exception 'pendência % não está aberta', p_id;
  end if;
  if v.tipo ~ '_(sem_par|ambiguo)$' then
    raise exception 'pendência de de-para fecha corrigindo o cadastro, não à mão';
  end if;
  if v.tipo = 'item_sem_categoria' then
    raise exception 'pendência de item sem categoria fecha ligando o item a uma categoria, não à mão';
  end if;
  if v.tipo = 'convenio_sem_unidade' then
    raise exception 'pendência de convênio sem unidade fecha escolhendo a unidade em Cadastros, não à mão';
  end if;

  update public.pendencias
     set estado = 'resolvida', resolvido_em = now(), resolvido_por = p_usuario, justificativa = v_justificativa
   where id = p_id;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'pendencia_resolvida', 'pendencias', p_id::text,
          jsonb_build_object('tipo', v.tipo, 'empresa', v.empresa, 'referencia', v.referencia,
                             'justificativa', v_justificativa));
end;
$$;

-- A aba (issue 12) filtra pela unidade do convênio: 'stella', 'sabin' ou 'todas'. Procedimento de convênio sem
-- unidade (ou sem convênio no de-para) só entra em 'todas'.
create function public.convenio_na_aba(p_unidade text, p_aba text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_aba when 'todas' then true when 'stella' then p_unidade = 'stella' when 'sabin' then p_unidade = 'sabin' end
           is true;
$$;

create function public.validar_aba(p_aba text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_aba is null or p_aba not in ('stella', 'sabin', 'todas') then
    raise exception 'aba inválida: %', p_aba;
  end if;
end;
$$;

-- Issue 06 com a aba (issue 13). O agrupamento 'unidade' passa a ser a unidade do convênio (Stella Central, Albert
-- Sabin, Sem unidade): o local do ProDoctor é sempre Stella Central e não separava nada. Os grupos particionam a
-- mesma base, então somam o total.
drop function public.resumo_receita(text);
create function public.resumo_receita(p_mes text, p_aba text default 'todas')
returns table (agrupamento text, id bigint, nome text, eh_medico boolean, linhas bigint,
               bruto text, glosa text, recuperado text, liquido text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with base as (
    select r.profissional_id, c.unidade,
           coalesce(r.valor_total, 0) as b, coalesce(r.valor_glosa, 0) as g, coalesce(r.valor_recuperado, 0) as rc
      from public.recebiveis r left join public.convenios c on c.id = r.convenio_id
     where r.mes = p_mes and r.visto_na_ultima_sync and public.convenio_na_aba(c.unidade, p_aba)
  )
  select 'total', null::bigint, 'Total', null::boolean, count(*), sum(b)::text, sum(g)::text, sum(rc)::text,
         (sum(b) - sum(g) + sum(rc))::text
    from base
  union all
  select 'unidade', null::bigint,
         case base.unidade when 'stella' then 'Stella Central' when 'sabin' then 'Albert Sabin' else 'Sem unidade' end,
         null::boolean, count(*), sum(b)::text, sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base group by base.unidade
  union all
  select 'profissional', p.id, coalesce(p.nome, 'Sem profissional no de-para'), p.eh_medico, count(*), sum(b)::text,
         sum(g)::text, sum(rc)::text, (sum(b) - sum(g) + sum(rc))::text
    from base left join public.profissionais p on p.id = base.profissional_id group by p.id, p.nome, p.eh_medico;
end;
$$;

-- Issue 07 com a aba (issue 13). Em 'todas', os títulos como estão. Numa unidade, cada título entra só com as linhas
-- dos convênios dela, somadas exato e arredondadas uma vez (meio para cima, como arredondarParaCentavos): um lote que
-- misture as duas unidades aparece nas duas, cada uma com a sua parte.
drop function public.resumo_repasses(text);
create function public.resumo_repasses(p_mes text, p_aba text default 'todas')
returns table (agrupamento text, numero_repasse text, data_repasse date, profissional_id bigint, nome text, eh_medico boolean,
               titulos bigint, linhas bigint, total_exato text, total_centavos text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with titulos as (
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, t.linhas::bigint as linhas,
           t.total_exato, t.total_centavos
      from public.titulos_repasse t
     where t.mes = p_mes and t.ativo and p_aba = 'todas'
    union all
    select t.numero_repasse, t.nome_profissional_origem, t.profissional_id, t.data_repasse, count(*), sum(r.valor_repassado_medico),
           (round(sum(r.valor_repassado_medico), 2) * 100)::bigint
      from public.titulos_repasse t
      join public.repasses r on r.empresa = t.empresa and r.numero_repasse = t.numero_repasse
                            and r.nome_profissional_origem = t.nome_profissional_origem and r.visto_na_ultima_sync
      left join public.convenios c on c.id = r.convenio_id
     where t.mes = p_mes and t.ativo and p_aba <> 'todas' and public.convenio_na_aba(c.unidade, p_aba)
     group by t.id
  ),
  base as (
    select t.*, p.nome as nome_cadastro, p.eh_medico,
           coalesce('id:' || t.profissional_id, 'nome:' || t.nome_profissional_origem) as grupo
      from titulos t left join public.profissionais p on p.id = t.profissional_id
  )
  select x.agrupamento, x.numero_repasse, x.data_repasse, x.profissional_id, x.nome, x.eh_medico, x.titulos, x.linhas,
         x.total_exato::text, x.total_centavos::text
    from (
      select 'total' as agrupamento, null::text as numero_repasse, null::date as data_repasse, null::bigint as profissional_id,
             'Total' as nome, null::boolean as eh_medico, count(*) as titulos, coalesce(sum(b.linhas), 0)::bigint as linhas,
             coalesce(sum(b.total_exato), 0) as total_exato, coalesce(sum(b.total_centavos), 0) as total_centavos
        from base b
      union all
      select 'profissional', null, null, max(b.profissional_id), coalesce(max(b.nome_cadastro), max(b.nome_profissional_origem)),
             bool_and(b.eh_medico), count(*), sum(b.linhas)::bigint, sum(b.total_exato), sum(b.total_centavos)
        from base b group by b.grupo
      union all
      select 'titulo', b.numero_repasse, b.data_repasse, b.profissional_id, coalesce(b.nome_cadastro, b.nome_profissional_origem),
             b.eh_medico, 1, b.linhas, b.total_exato, b.total_centavos
        from base b
    ) x
   order by x.total_centavos desc, x.total_exato desc, x.data_repasse, x.numero_repasse, x.nome;
end;
$$;

drop function public.a_repassar();
create function public.a_repassar(p_aba text default 'todas')
returns table (profissional_id bigint, nome text, eh_medico boolean, procedimentos bigint, bruto text, mes_mais_antigo text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  select max(r.profissional_id), coalesce(max(p.nome), max(r.nome_profissional_origem)), bool_and(p.eh_medico), count(*),
         coalesce(sum(r.valor_total), 0)::text, min(r.mes)
    from public.recebiveis r
    left join public.profissionais p on p.id = r.profissional_id
    left join public.convenios c on c.id = r.convenio_id
   where r.visto_na_ultima_sync and not r.nao_repassar and public.convenio_na_aba(c.unidade, p_aba)
     and not exists (select 1 from public.repasses rp where rp.recebivel_id = r.id and rp.visto_na_ultima_sync)
   group by coalesce('id:' || r.profissional_id, 'nome:' || r.nome_profissional_origem)
   order by coalesce(sum(r.valor_total), 0) desc;
end;
$$;

-- Abre as pendências dos convênios que já nascem sem unidade (os "Sabin Sinai").
select public.conferir_convenios_sem_unidade();

revoke execute on function public.conferir_convenios_sem_unidade() from public, anon, authenticated;
grant execute on function public.conferir_convenios_sem_unidade() to service_role;
revoke execute on function public.definir_unidade_do_convenio(bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.definir_unidade_do_convenio(bigint, text, uuid) to service_role;
revoke execute on function public.convenio_na_aba(text, text) from public, anon, authenticated;
grant execute on function public.convenio_na_aba(text, text) to service_role;
revoke execute on function public.validar_aba(text) from public, anon, authenticated;
grant execute on function public.validar_aba(text) to service_role;
revoke execute on function public.resumo_receita(text, text) from public, anon, authenticated;
grant execute on function public.resumo_receita(text, text) to service_role;
revoke execute on function public.resumo_repasses(text, text) from public, anon, authenticated;
grant execute on function public.resumo_repasses(text, text) to service_role;
revoke execute on function public.a_repassar(text) from public, anon, authenticated;
grant execute on function public.a_repassar(text) to service_role;
