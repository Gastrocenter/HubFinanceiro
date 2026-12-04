-- Issue 25: o de-para com o Omie. Uma conta só pode ir para o Omie (issue 26) quando o Hub sabe o app (pela unidade),
-- a categoria do Omie (pelo item do plano), o departamento da unidade e o cliente ou fornecedor. Nada aqui escreve no
-- Omie nem muda dado do ProDoctor. Decidido com o usuário em 04/12/2026:
--   - a categoria do Omie é ligada por item do plano (sem o sufixo da unidade), não pela categoria do Hub;
--   - uma ligação só vale nos dois apps (o plano de categorias é o mesmo); código que não existir num app vira falta
--     nas contas daquele app;
--   - a unidade por item (raiz fora de 1, 2 e 3) saiu do escopo: no banco só existe a raiz 0, que não vai ao Omie.

-- 1. CNPJ, numérico ou alfanumérico (IN RFB 2.229/2024: 12 caracteres [0-9A-Z] e 2 dígitos verificadores; cada
--    caractere vale o código ASCII menos 48). Espelho de validarCnpj em src/cadastros/cnpj.ts: mudou aqui, muda lá.
create function public.cnpj_valido(p_cnpj text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_pesos1 constant int[] := '{5,4,3,2,9,8,7,6,5,4,3,2}';
  v_pesos2 constant int[] := '{6,5,4,3,2,9,8,7,6,5,4,3,2}';
  v_soma int;
  v_dv1 int;
  v_dv2 int;
begin
  if p_cnpj is null or p_cnpj !~ '^[0-9A-Z]{12}[0-9]{2}$' or p_cnpj ~ '^(.)\1{13}$' then
    return false;
  end if;
  v_soma := 0;
  for i in 1..12 loop v_soma := v_soma + (ascii(substr(p_cnpj, i, 1)) - 48) * v_pesos1[i]; end loop;
  v_dv1 := case when v_soma % 11 < 2 then 0 else 11 - v_soma % 11 end;
  v_soma := 0;
  for i in 1..13 loop v_soma := v_soma + (ascii(substr(p_cnpj, i, 1)) - 48) * v_pesos2[i]; end loop;
  v_dv2 := case when v_soma % 11 < 2 then 0 else 11 - v_soma % 11 end;
  return substr(p_cnpj, 13, 1)::int = v_dv1 and substr(p_cnpj, 14, 1)::int = v_dv2;
end;
$$;

-- 2. Médico PJ: CNPJ (só os 14 caracteres, sem pontuação) e razão social, os dois juntos. A razão social vai para o
--    cadastro de fornecedor do Omie, que aceita até 60 caracteres.
alter table public.profissionais
  add column cnpj text check (cnpj is null or public.cnpj_valido(cnpj)),
  add column razao_social text check (razao_social is null or (razao_social = btrim(razao_social) and razao_social <> ''
                                                                and length(razao_social) <= 60)),
  add constraint profissionais_pj_completo check ((cnpj is null) = (razao_social is null));

-- Grava (ou apaga, com os dois nulos) o PJ de um médico. Só médico recebe PJ; apagar vale sempre. Auditado.
create function public.definir_pj_do_profissional(p_profissional_id bigint, p_cnpj text, p_razao_social text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v public.profissionais;
  v_cnpj text := nullif(regexp_replace(upper(coalesce(p_cnpj, '')), '[^0-9A-Z]', '', 'g'), '');
  v_razao text := nullif(regexp_replace(btrim(coalesce(p_razao_social, '')), '\s+', ' ', 'g'), '');
begin
  select * into v from public.profissionais where id = p_profissional_id for update;
  if not found then
    raise exception 'profissional % não existe', p_profissional_id;
  end if;
  if (v_cnpj is null) <> (v_razao is null) then
    raise exception 'CNPJ e razão social vão juntos';
  end if;
  if v_cnpj is not null and v.eh_medico is distinct from true then
    raise exception 'só médico tem PJ de repasse';
  end if;
  if v_cnpj is not null and not public.cnpj_valido(v_cnpj) then
    raise exception 'CNPJ inválido: %', v_cnpj;
  end if;
  if v.cnpj is not distinct from v_cnpj and v.razao_social is not distinct from v_razao then
    return false;
  end if;

  update public.profissionais set cnpj = v_cnpj, razao_social = v_razao where id = p_profissional_id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'pj_do_medico_alterado', 'profissionais', p_profissional_id::text,
          jsonb_build_object('antes', jsonb_build_object('cnpj', v.cnpj, 'razao_social', v.razao_social),
                             'depois', jsonb_build_object('cnpj', v_cnpj, 'razao_social', v_razao)));
  return true;
end;
$$;

-- 3. O app do Omie de cada unidade do Hub (omie_apps.unidades). Caixa e unidade sem app: nulo.
create function public.app_da_unidade(p_unidade text)
returns text
language sql
stable
set search_path = ''
as $$
  select a.codigo from public.omie_apps a where p_unidade = any (a.unidades) order by a.codigo limit 1;
$$;

-- 4. Categoria do Omie em que se pode lançar uma conta da natureza: lida pela issue 24, não excluída, não totalizadora,
--    ativa, fora das de transferência e do lado certo (despesa para a pagar, receita para a receber).
create view public.categorias_omie_lancaveis
with (security_invoker = true)
as
select r.app, r.codigo_omie as codigo, r.descricao, n.natureza
  from public.omie_registros r
  cross join lateral (values ('pagar', 'conta_despesa'), ('receber', 'conta_receita')) as n (natureza, campo)
 where r.tipo = 'categoria' and not r.excluido
   and r.dados ->> 'totalizadora' = 'N'
   and coalesce(r.dados ->> 'conta_inativa', 'N') = 'N'
   and coalesce(r.dados ->> 'transferencia', 'N') = 'N'
   and r.dados ->> n.campo = 'S';

-- 5. A ligação do item do plano (sem o sufixo da unidade) a um código de categoria do Omie. Vale nos dois apps.
create table public.categoria_omie_do_item (
  natureza text not null check (natureza in ('pagar', 'receber')),
  item text not null check (item <> '' and item = public.item_sem_unidade(item)),
  codigo_omie text not null check (codigo_omie ~ '^[0-9]+(\.[0-9]+)*$'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (natureza, item)
);

-- Liga (ou desliga, com p_codigo nulo) um item a uma categoria do Omie. O código precisa ser lançável na natureza em
-- pelo menos um app. Mesmas checagens de item de definir_grupo_do_item. Auditado; devolve se mudou.
create function public.definir_categoria_omie_do_item(p_natureza text, p_item text, p_codigo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_antes text;
begin
  if p_natureza is null or p_natureza not in ('pagar', 'receber') then
    raise exception 'natureza inválida: %', coalesce(p_natureza, 'null');
  end if;
  if p_item is null or p_item = '' or p_item is distinct from public.item_sem_unidade(p_item) then
    raise exception 'item inválido: %', coalesce(p_item, 'null');
  end if;
  if not exists (select 1 from public.plano_financeiro p
                  where p.tipo = 'grupo_receita_despesa' and public.natureza_do_plano(p.codigo) = p_natureza
                    and public.item_sem_unidade(p.nome) = p_item)
     and not exists (select 1 from public.contas_pagar_receber c
                      where public.natureza_do_plano(c.grupo_receita_despesa) = p_natureza
                        and public.item_sem_unidade(c.nome_grupo_receita_despesa) = p_item) then
    raise exception 'o item "%" não está no plano financeiro nem em conta', p_item;
  end if;
  if p_codigo is not null and not exists (select 1 from public.categorias_omie_lancaveis l
                                           where l.codigo = p_codigo and l.natureza = p_natureza) then
    raise exception 'a categoria % do Omie não aceita lançamento a %', p_codigo, p_natureza;
  end if;

  select l.codigo_omie into v_antes from public.categoria_omie_do_item l
   where l.natureza = p_natureza and l.item = p_item for update;
  if v_antes is not distinct from p_codigo then return false; end if;

  if p_codigo is null then
    delete from public.categoria_omie_do_item where natureza = p_natureza and item = p_item;
  else
    insert into public.categoria_omie_do_item (natureza, item, codigo_omie) values (p_natureza, p_item, p_codigo)
    on conflict (natureza, item) do update set codigo_omie = excluded.codigo_omie, atualizado_em = now();
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'categoria_do_omie_alterada', 'categoria_omie_do_item', p_natureza || ':' || p_item,
          jsonb_build_object('natureza', p_natureza, 'item', p_item, 'antes', v_antes, 'depois', p_codigo));
  return true;
end;
$$;

-- 6. O departamento do Omie de cada unidade, escolhido entre os do app dela.
create table public.departamento_omie_da_unidade (
  unidade text primary key check (unidade in ('stella', 'sabin')),
  codigo_omie text not null check (codigo_omie <> ''),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create function public.departamento_omie_valido(p_app text, p_codigo text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.omie_registros r
                  where r.app = p_app and r.tipo = 'departamento' and r.codigo_omie = p_codigo and not r.excluido
                    and coalesce(r.dados ->> 'inativo', 'N') <> 'S');
$$;

create function public.definir_departamento_da_unidade(p_unidade text, p_codigo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_app text := public.app_da_unidade(p_unidade);
  v_antes text;
begin
  if p_unidade is null or p_unidade not in ('stella', 'sabin') then
    raise exception 'unidade inválida: %', coalesce(p_unidade, 'null');
  end if;
  if v_app is null then
    raise exception 'a unidade % não tem app do Omie', p_unidade;
  end if;
  if p_codigo is not null and not public.departamento_omie_valido(v_app, p_codigo) then
    raise exception 'o departamento % não existe ativo no app %', p_codigo, v_app;
  end if;

  select d.codigo_omie into v_antes from public.departamento_omie_da_unidade d where d.unidade = p_unidade for update;
  if v_antes is not distinct from p_codigo then return false; end if;

  if p_codigo is null then
    delete from public.departamento_omie_da_unidade where unidade = p_unidade;
  else
    insert into public.departamento_omie_da_unidade (unidade, codigo_omie) values (p_unidade, p_codigo)
    on conflict (unidade) do update set codigo_omie = excluded.codigo_omie, atualizado_em = now();
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'departamento_do_omie_alterado', 'departamento_omie_da_unidade', p_unidade,
          jsonb_build_object('unidade', p_unidade, 'app', v_app, 'antes', v_antes, 'depois', p_codigo));
  return true;
end;
$$;

-- 7. Fornecedor, prestador ou convênio das contas (pelo nome, como o ProDoctor manda) ligado a um cadastro que já
--    existe no Omie, por app. Sem ligação, o envio (issue 26) cria o cadastro.
create table public.cadastro_omie_ligado (
  app text not null references public.omie_apps (codigo) on delete restrict,
  tipo text not null check (tipo in ('Fornecedor', 'Prestador de Serviço', 'Convênio')),
  nome text not null check (nome <> '' and nome = btrim(nome)),
  codigo_omie text not null check (codigo_omie <> ''),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (app, tipo, nome)
);

create function public.definir_cadastro_omie(p_app text, p_tipo text, p_nome text, p_codigo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_antes text;
begin
  if not exists (select 1 from public.omie_apps a where a.codigo = p_app) then
    raise exception 'app do Omie inexistente: %', coalesce(p_app, 'null');
  end if;
  if p_tipo is null or p_tipo not in ('Fornecedor', 'Prestador de Serviço', 'Convênio') then
    raise exception 'tipo inválido: %', coalesce(p_tipo, 'null');
  end if;
  if not exists (select 1 from public.contas_pagar_receber c
                  where c.tipo_cliente_fornecedor = p_tipo and btrim(c.cliente_fornecedor) = p_nome) then
    raise exception 'nenhuma conta tem % "%"', lower(p_tipo), coalesce(p_nome, 'null');
  end if;
  if p_codigo is not null and not exists (select 1 from public.omie_registros r
                                           where r.app = p_app and r.tipo = 'cliente' and r.codigo_omie = p_codigo
                                             and not r.excluido) then
    raise exception 'o cadastro % não existe no app %', p_codigo, p_app;
  end if;

  select l.codigo_omie into v_antes from public.cadastro_omie_ligado l
   where l.app = p_app and l.tipo = p_tipo and l.nome = p_nome for update;
  if v_antes is not distinct from p_codigo then return false; end if;

  if p_codigo is null then
    delete from public.cadastro_omie_ligado where app = p_app and tipo = p_tipo and nome = p_nome;
  else
    insert into public.cadastro_omie_ligado (app, tipo, nome, codigo_omie) values (p_app, p_tipo, p_nome, p_codigo)
    on conflict (app, tipo, nome) do update set codigo_omie = excluded.codigo_omie, atualizado_em = now();
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'cadastro_do_omie_ligado', 'cadastro_omie_ligado', p_app || ':' || p_tipo || ':' || p_nome,
          jsonb_build_object('app', p_app, 'tipo', p_tipo, 'nome', p_nome, 'antes', v_antes, 'depois', p_codigo));
  return true;
end;
$$;

-- 8. O que falta para cada conta ir ao Omie. Uma regra só, lida pela tela de contas e pelas pendências.
--    `fora`: raiz 0, transferência e transição de sistema, que não vão (ADR-0006).
--    Faltas: 'unidade' (sem app), 'categoria' (item sem categoria do Omie lançável no app), 'departamento' (unidade
--    sem departamento ativo no app) e 'cliente' (conta que não é de paciente e não tem nome). Paciente vai no cliente
--    genérico do app (ADR-0006), então não falta.
create function public.prontidao_omie()
returns table (id bigint, unidade text, app text, natureza_do_plano text, item text, fora boolean, faltas text[])
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with contas as materialized (
    select c.id as v_id, c.unidade as v_unidade, a.codigo as v_app,
           c.natureza_do_plano as v_natureza, c.item as v_item, c.fora as v_fora,
           c.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome
      from public.contas_do_resultado('todas') c
      -- O mesmo que app_da_unidade, numa junção só.
      left join lateral (select x.codigo from public.omie_apps x where c.unidade = any (x.unidades)
                          order by x.codigo limit 1) a on true
  ),
  categoria_ok as materialized (
    select l.natureza as v_natureza, l.item as v_item, k.app as v_app
      from public.categoria_omie_do_item l
      join public.categorias_omie_lancaveis k on k.codigo = l.codigo_omie and k.natureza = l.natureza
  ),
  departamento_ok as materialized (
    select d.unidade as v_unidade
      from public.departamento_omie_da_unidade d
     where public.departamento_omie_valido(public.app_da_unidade(d.unidade), d.codigo_omie)
  )
  select c.v_id, c.v_unidade, c.v_app, c.v_natureza, c.v_item, c.v_fora,
         case when c.v_fora then '{}'::text[] else array_remove(array[
           case when c.v_app is null then 'unidade' end,
           case when c.v_app is not null and not exists (select 1 from categoria_ok k
                                                          where k.v_natureza = c.v_natureza and k.v_item = c.v_item
                                                            and k.v_app = c.v_app) then 'categoria' end,
           case when c.v_app is not null and not exists (select 1 from departamento_ok d where d.v_unidade = c.v_unidade)
                then 'departamento' end,
           case when c.v_tipo is distinct from 'Paciente' and c.v_nome is null then 'cliente' end
         ], null) end
    from contas c;
end;
$$;

-- As contas que a tela mostra (issue 25: "toda conta mostra se está pronta para o Omie ou o que falta").
create function public.prontidao_omie_das_contas(p_ids bigint[])
returns table (id bigint, app text, fora boolean, faltas text[])
language sql
stable
set search_path = ''
as $$
  select p.id, p.app, p.fora, p.faltas from public.prontidao_omie() p where p.id = any (p_ids);
$$;

-- 9. Pendências do de-para, só nos apps que já têm data de corte (antes dela nada vai ao Omie, e o plano de
--    categorias ainda pode ser o padrão): item usado em conta sem categoria do Omie lançável no app, e unidade sem
--    departamento. Fecham sozinhas quando a ligação é feita. Idempotente, como conferir_itens_sem_grupo_do_dre.
create function public.conferir_de_para_do_omie()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_novas integer;
  v_resolvidas integer;
begin
  perform pg_advisory_xact_lock(hashtext('conferir_de_para_do_omie'));

  with faltas as materialized (
    select p.* from public.prontidao_omie() p
      join public.omie_apps a on a.codigo = p.app and a.data_de_corte is not null
     where not p.fora
  ),
  devidas as (
    select distinct 'item_sem_categoria_do_omie' as tipo, f.app as empresa, f.natureza_do_plano || ':' || f.item as referencia,
           'Item do plano sem categoria do Omie' as descricao,
           jsonb_build_object('natureza', f.natureza_do_plano, 'item', f.item, 'app', f.app) as detalhes
      from faltas f where 'categoria' = any (f.faltas)
    union
    select distinct 'unidade_sem_departamento_do_omie', f.app, f.unidade, 'Unidade sem departamento do Omie',
           jsonb_build_object('unidade', f.unidade, 'app', f.app)
      from faltas f where 'departamento' = any (f.faltas)
  ),
  novas as (
    insert into public.pendencias (tipo, empresa, referencia, descricao, detalhes)
    select d.tipo, d.empresa, d.referencia, d.descricao, d.detalhes
      from devidas d
     where not exists (select 1 from public.pendencias p
                        where p.tipo = d.tipo and p.empresa = d.empresa and p.referencia = d.referencia and p.estado = 'aberta')
    returning 1
  ),
  resolvidas as (
    update public.pendencias p
       set estado = 'resolvida', resolvido_em = now()
     where p.tipo in ('item_sem_categoria_do_omie', 'unidade_sem_departamento_do_omie') and p.estado = 'aberta'
       and not exists (select 1 from devidas d where d.tipo = p.tipo and d.empresa = p.empresa and d.referencia = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;

  if v_novas + v_resolvidas > 0 then
    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('de_para_do_omie_conferido', 'pendencias', 'omie',
            jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas));
  end if;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 10. As pendências do de-para do Omie fecham ligando, não à mão. Igual à versão de 20261203235636_dre_gerencial.sql,
--     mais essas recusas.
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
  if v.tipo = 'item_sem_grupo_do_dre' then
    raise exception 'pendência de item sem grupo do DRE fecha ligando o item a um grupo, não à mão';
  end if;
  if v.tipo = 'convenio_sem_unidade' then
    raise exception 'pendência de convênio sem unidade fecha escolhendo a unidade em Cadastros, não à mão';
  end if;
  if v.tipo = 'item_sem_categoria_do_omie' then
    raise exception 'pendência de item sem categoria do Omie fecha ligando o item em Categorias, não à mão';
  end if;
  if v.tipo = 'unidade_sem_departamento_do_omie' then
    raise exception 'pendência de unidade sem departamento fecha escolhendo o departamento em Cadastros → Omie, não à mão';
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

-- 11. Fechado ao navegador (ADR-0002).
alter table public.categoria_omie_do_item enable row level security;
alter table public.categoria_omie_do_item force row level security;
alter table public.departamento_omie_da_unidade enable row level security;
alter table public.departamento_omie_da_unidade force row level security;
alter table public.cadastro_omie_ligado enable row level security;
alter table public.cadastro_omie_ligado force row level security;
revoke all on public.categoria_omie_do_item, public.departamento_omie_da_unidade, public.cadastro_omie_ligado,
              public.categorias_omie_lancaveis
  from public, anon, authenticated;
grant select, insert, update, delete on public.categoria_omie_do_item, public.departamento_omie_da_unidade,
                                       public.cadastro_omie_ligado to service_role;
grant select on public.categorias_omie_lancaveis to service_role;

revoke execute on function public.cnpj_valido(text) from public, anon, authenticated;
revoke execute on function public.definir_pj_do_profissional(bigint, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.app_da_unidade(text) from public, anon, authenticated;
revoke execute on function public.definir_categoria_omie_do_item(text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.departamento_omie_valido(text, text) from public, anon, authenticated;
revoke execute on function public.definir_departamento_da_unidade(text, text, uuid) from public, anon, authenticated;
revoke execute on function public.definir_cadastro_omie(text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.prontidao_omie() from public, anon, authenticated;
revoke execute on function public.prontidao_omie_das_contas(bigint[]) from public, anon, authenticated;
revoke execute on function public.conferir_de_para_do_omie() from public, anon, authenticated;
revoke execute on function public.resolver_pendencia(bigint, uuid, text) from public, anon, authenticated;
grant execute on function public.cnpj_valido(text) to service_role;
grant execute on function public.definir_pj_do_profissional(bigint, text, text, uuid) to service_role;
grant execute on function public.app_da_unidade(text) to service_role;
grant execute on function public.definir_categoria_omie_do_item(text, text, text, uuid) to service_role;
grant execute on function public.departamento_omie_valido(text, text) to service_role;
grant execute on function public.definir_departamento_da_unidade(text, text, uuid) to service_role;
grant execute on function public.definir_cadastro_omie(text, text, text, text, uuid) to service_role;
grant execute on function public.prontidao_omie() to service_role;
grant execute on function public.prontidao_omie_das_contas(bigint[]) to service_role;
grant execute on function public.conferir_de_para_do_omie() to service_role;
grant execute on function public.resolver_pendencia(bigint, uuid, text) to service_role;
