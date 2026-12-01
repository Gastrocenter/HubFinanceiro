-- Issue 29: tela de usuários. Sem tabela nova — "desativado" é nenhum perfil ativo, que é o que `carregarSessao` já
-- exige para deixar entrar. Só a troca de perfis é função: a regra do último administrador precisa valer também com a
-- tela aberta em duas abas, e a auditoria tem que entrar na mesma transação.

create or replace function public.definir_perfis_do_usuario(
  p_usuario uuid,
  p_perfis public.perfil[],
  p_ator uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  pedidos public.perfil[] := coalesce(p_perfis, '{}'::public.perfil[]);
  antes public.perfil[];
  depois public.perfil[];
  tinha_linha boolean;
  outros_admins integer;
begin
  if p_ator is null then
    raise exception 'ator obrigatório: a auditoria precisa de quem mudou';
  end if;

  -- A função não confia só na permissão da tela: quem muda perfil precisa ser administrador ativo.
  if not exists (
    select 1 from public.perfis_usuarios
     where usuario_id = p_ator and perfil = 'admin' and ativo
  ) then
    raise exception 'quem muda perfil precisa ser administrador ativo' using errcode = 'HUB02';
  end if;

  select exists (select 1 from public.perfis_usuarios where usuario_id = p_usuario)
    into tinha_linha;

  select coalesce(array_agg(perfil order by perfil), '{}'::public.perfil[])
    into antes
    from public.perfis_usuarios
   where usuario_id = p_usuario
     and ativo;

  -- O Hub não pode ficar sem quem abra /admin. Vale também para o admin que tenta tirar o próprio perfil.
  if 'admin' = any (antes) and not ('admin' = any (pedidos)) then
    select count(*)
      into outros_admins
      from public.perfis_usuarios
     where perfil = 'admin'
       and ativo
       and usuario_id <> p_usuario;
    if outros_admins = 0 then
      raise exception 'o Hub precisa de pelo menos um administrador ativo' using errcode = 'HUB01';
    end if;
  end if;

  insert into public.perfis_usuarios (usuario_id, perfil, ativo)
  select distinct p_usuario, p, true
    from unnest(pedidos) as p
  on conflict (usuario_id, perfil) do update set ativo = true;

  update public.perfis_usuarios
     set ativo = false
   where usuario_id = p_usuario
     and ativo
     and not (perfil = any (pedidos));

  select coalesce(array_agg(perfil order by perfil), '{}'::public.perfil[])
    into depois
    from public.perfis_usuarios
   where usuario_id = p_usuario
     and ativo;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  select p_ator, 'perfil_concedido', 'perfis_usuarios', p_usuario::text, jsonb_build_object('perfil', p)
    from unnest(depois) as p
   where not (p = any (antes));

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  select p_ator, 'perfil_revogado', 'perfis_usuarios', p_usuario::text, jsonb_build_object('perfil', p)
    from unnest(antes) as p
   where not (p = any (depois));

  if cardinality(antes) > 0 and cardinality(depois) = 0 then
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_ator, 'usuario_desativado', 'perfis_usuarios', p_usuario::text, jsonb_build_object('perfis', to_jsonb(antes)));
  elsif tinha_linha and cardinality(antes) = 0 and cardinality(depois) > 0 then
    insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_ator, 'usuario_reativado', 'perfis_usuarios', p_usuario::text, jsonb_build_object('perfis', to_jsonb(depois)));
  end if;

  return jsonb_build_object('antes', to_jsonb(antes), 'depois', to_jsonb(depois));
end;
$$;

revoke execute on function public.definir_perfis_do_usuario(uuid, public.perfil[], uuid) from public, anon, authenticated;
grant execute on function public.definir_perfis_do_usuario(uuid, public.perfil[], uuid) to service_role;
