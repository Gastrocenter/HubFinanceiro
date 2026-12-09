-- Teste da issue 29: definir_perfis_do_usuario liga/desliga perfis, grava auditoria na mesma transação e recusa
-- deixar o Hub sem administrador ativo. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  admin_id uuid := gen_random_uuid();
  alvo_id uuid := gen_random_uuid();
  n integer;
  r jsonb;
  falhas text := '';
begin
  insert into auth.users (id, email) values (admin_id, 'ator-teste-29@teste.local'), (alvo_id, 'alvo-teste-29@teste.local');
  -- O primeiro admin nasce direto na tabela: a função só aceita quem já é administrador ativo.
  insert into public.perfis_usuarios (usuario_id, perfil, ativo) values (admin_id, 'admin', true);
  -- O teste conta o Hub sem os admins de verdade, para o caso do último admin.
  update public.perfis_usuarios set ativo = false where perfil = 'admin' and usuario_id <> admin_id;

  -- 1) concede aprovador ao alvo e audita
  r := public.definir_perfis_do_usuario(alvo_id, array['aprovador']::public.perfil[], admin_id);
  if r->'depois' <> '["aprovador"]'::jsonb then falhas := falhas || ' DEPOIS_ESPERADO_APROVADOR'; end if;
  select count(*) into n from public.auditoria
   where entidade_id = alvo_id::text and acao = 'perfil_concedido' and usuario_id = admin_id;
  if n <> 1 then falhas := falhas || ' AUDITORIA_CONCESSAO_ESPERADO_1_VEIO_' || n; end if;

  -- 2) desativa: sem perfil ativo o usuário não entra (é o que carregarSessao exige)
  r := public.definir_perfis_do_usuario(alvo_id, '{}'::public.perfil[], admin_id);
  if jsonb_array_length(r->'depois') <> 0 then falhas := falhas || ' DESATIVAR_NAO_ZEROU'; end if;
  select count(*) into n from public.perfis_usuarios where usuario_id = alvo_id and ativo;
  if n <> 0 then falhas := falhas || ' AINDA_TEM_PERFIL_ATIVO'; end if;
  select count(*) into n from public.auditoria
   where entidade_id = alvo_id::text and acao = 'usuario_desativado';
  if n <> 1 then falhas := falhas || ' AUDITORIA_DESATIVACAO_ESPERADO_1_VEIO_' || n; end if;

  -- 3) reativa já com outro perfil: a linha antiga volta e a nova entra
  r := public.definir_perfis_do_usuario(alvo_id, array['financeiro']::public.perfil[], admin_id);
  if r->'depois' <> '["financeiro"]'::jsonb then falhas := falhas || ' DEPOIS_ESPERADO_FINANCEIRO'; end if;
  select count(*) into n from public.auditoria
   where entidade_id = alvo_id::text and acao = 'usuario_reativado';
  if n <> 1 then falhas := falhas || ' AUDITORIA_REATIVACAO_ESPERADO_1_VEIO_' || n; end if;

  -- 4) o último admin não pode se rebaixar
  begin
    perform public.definir_perfis_do_usuario(admin_id, array['financeiro']::public.perfil[], admin_id);
    falhas := falhas || ' ULTIMO_ADMIN_REBAIXADO';
  exception when others then
    if sqlstate <> 'HUB01' then
      falhas := falhas || ' ERRO_INESPERADO_' || sqlstate || '_' || sqlerrm;
    end if;
  end;

  -- 5) com outro admin ativo, o rebaixamento passa
  perform public.definir_perfis_do_usuario(alvo_id, array['admin']::public.perfil[], admin_id);
  perform public.definir_perfis_do_usuario(admin_id, array['financeiro']::public.perfil[], admin_id);

  -- 6) sem ator não grava nada
  begin
    perform public.definir_perfis_do_usuario(alvo_id, array['aprovador']::public.perfil[], null);
    falhas := falhas || ' ATOR_NULO_PERMITIDO';
  exception when others then
    if sqlerrm not like 'ator obrigatório%' then falhas := falhas || ' ERRO_ATOR_INESPERADO_' || sqlerrm; end if;
  end;

  -- 7) quem não é administrador ativo não muda perfil
  begin
    perform public.definir_perfis_do_usuario(alvo_id, array['aprovador']::public.perfil[], admin_id);
    falhas := falhas || ' ATOR_SEM_ADMIN_PERMITIDO';
  exception when others then
    if sqlstate <> 'HUB02' then falhas := falhas || ' ERRO_ATOR_SEM_ADMIN_' || sqlstate; end if;
  end;

  if falhas <> '' then
    raise exception 'TESTE_FALHOU:%', falhas;
  end if;
  raise exception 'TESTE_OK';
end;
$$;
