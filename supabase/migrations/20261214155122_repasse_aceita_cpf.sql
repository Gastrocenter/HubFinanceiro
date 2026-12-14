-- Issue 47: quem recebe o repasse pode ser pessoa física. O profissional passa a ter CNPJ ou CPF, um dos dois, com a
-- razão social (ou o nome completo). O CPF fica em coluna própria; a auditoria guarda só os seis do meio.

-- 1. O CPF como o banco guarda: 11 dígitos, sem pontuação. Espelho de cpfValido em src/cadastros/documento.ts.
create function public.cpf_valido(p_cpf text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_soma integer;
begin
  if p_cpf is null or p_cpf !~ '^[0-9]{11}$' or p_cpf ~ '^(.)\1{10}$' then return false; end if;
  for n in 9..10 loop
    v_soma := 0;
    for i in 1..n loop v_soma := v_soma + substr(p_cpf, i, 1)::int * (n + 2 - i); end loop;
    if (v_soma * 10 % 11) % 10 <> substr(p_cpf, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end;
$$;

-- "12345678909" → "***.456.789-**": o que aparece fora do cadastro (auditoria e origem do título do Omie).
create function public.cpf_mascarado(p_cpf text)
returns text
language sql
immutable
set search_path = ''
as $$ select '***.' || substr(p_cpf, 4, 3) || '.' || substr(p_cpf, 7, 3) || '-**' $$;

alter table public.profissionais
  add column cpf text check (cpf is null or public.cpf_valido(cpf)),
  drop constraint profissionais_pj_completo,
  add constraint profissionais_um_documento check (cnpj is null or cpf is null),
  add constraint profissionais_pj_completo check ((coalesce(cnpj, cpf) is null) = (razao_social is null));

-- 2. Mesma assinatura de antes: `p_cnpj` aceita o CNPJ ou o CPF (11 dígitos), para o código no ar continuar valendo.
create or replace function public.definir_pj_do_profissional(p_profissional_id bigint, p_cnpj text, p_razao_social text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v public.profissionais;
  v_documento text := nullif(regexp_replace(upper(coalesce(p_cnpj, '')), '[^0-9A-Z]', '', 'g'), '');
  v_cnpj text;
  v_cpf text;
  v_razao text := nullif(regexp_replace(btrim(coalesce(p_razao_social, '')), '\s+', ' ', 'g'), '');
begin
  select * into v from public.profissionais where id = p_profissional_id for update;
  if not found then
    raise exception 'profissional % não existe', p_profissional_id;
  end if;
  if (v_documento is null) <> (v_razao is null) then
    raise exception 'CNPJ ou CPF e o nome vão juntos';
  end if;
  if v_documento is not null and v.eh_medico is distinct from true then
    raise exception 'só médico tem CNPJ ou CPF de repasse';
  end if;
  if length(v_documento) = 11 then v_cpf := v_documento; else v_cnpj := v_documento; end if;
  if v_cpf is not null and not public.cpf_valido(v_cpf) then
    raise exception 'CPF inválido';
  end if;
  if v_cnpj is not null and not public.cnpj_valido(v_cnpj) then
    raise exception 'CNPJ inválido: %', v_cnpj;
  end if;
  if v.cnpj is not distinct from v_cnpj and v.cpf is not distinct from v_cpf and v.razao_social is not distinct from v_razao then
    return false;
  end if;

  update public.profissionais set cnpj = v_cnpj, cpf = v_cpf, razao_social = v_razao where id = p_profissional_id;
  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'pj_do_medico_alterado', 'profissionais', p_profissional_id::text,
          jsonb_build_object('antes', jsonb_build_object('cnpj', v.cnpj, 'cpf', public.cpf_mascarado(v.cpf), 'razao_social', v.razao_social),
                             'depois', jsonb_build_object('cnpj', v_cnpj, 'cpf', public.cpf_mascarado(v_cpf), 'razao_social', v_razao)));
  return true;
end;
$$;

-- 3. Fechado ao navegador (ADR-0002).
revoke execute on function public.cpf_valido(text) from public, anon, authenticated;
revoke execute on function public.cpf_mascarado(text) from public, anon, authenticated;
grant execute on function public.cpf_valido(text) to service_role;
grant execute on function public.cpf_mascarado(text) to service_role;
