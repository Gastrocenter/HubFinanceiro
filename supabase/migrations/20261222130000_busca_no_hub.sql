-- Busca do Hub (22/12/2026): a barra do topo acha telas e também os dados — profissionais, convênios,
-- fornecedores e clientes das contas e as próprias contas (número, documento, histórico).
-- Só o servidor chama; cada grupo só vem se o perfil pode abrir a tela de destino (o servidor decide e passa os p_*).

-- Sem a extensão unaccent: as letras acentuadas do português viram as sem acento, e tudo em minúsculas.
create or replace function public.sem_acento(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(translate(coalesce(p_texto, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'));
$$;

create or replace function public.buscar_no_hub(
  p_texto text,
  p_profissionais boolean,
  p_convenios boolean,
  p_contas boolean,
  p_limite integer default 6
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_termo text := public.sem_acento(btrim(coalesce(p_texto, '')));
  v_padrao text;
  v_digitos text;
  v_limite integer := least(greatest(coalesce(p_limite, 6), 1), 20);
begin
  if length(v_termo) < 2 then
    return jsonb_build_object('profissionais', '[]'::jsonb, 'convenios', '[]'::jsonb, 'pessoas', '[]'::jsonb, 'contas', '[]'::jsonb);
  end if;
  -- % e _ digitados valem como letra, não como curinga.
  v_padrao := '%' || replace(replace(replace(v_termo, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_digitos := case when v_termo ~ '^(hub-)?[0-9]+$' then regexp_replace(v_termo, '[^0-9]', '', 'g') end;

  return jsonb_build_object(
    'profissionais', case when p_profissionais then coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'medico', p.eh_medico) order by p.nome)
      from (
        select id, nome, eh_medico from public.profissionais
        where public.sem_acento(nome) like v_padrao or public.sem_acento(razao_social) like v_padrao
        order by nome limit v_limite
      ) p
    ), '[]'::jsonb) else '[]'::jsonb end,

    'convenios', case when p_convenios then coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) order by c.nome)
      from (
        select id, nome from public.convenios
        where public.sem_acento(nome) like v_padrao
        order by nome limit v_limite
      ) c
    ), '[]'::jsonb) else '[]'::jsonb end,

    -- Fornecedor ou cliente, por natureza: o mês aberto é o da conta mais recente que já venceu (ou a próxima, se nenhuma venceu).
    'pessoas', case when p_contas then coalesce((
      select jsonb_agg(to_jsonb(g) order by g.nome, g.natureza)
      from (
        select cliente_fornecedor as nome,
               natureza_da_conta as natureza,
               count(*)::int as contas,
               coalesce(max(mes) filter (where data_vencimento <= current_date), min(mes)) as mes
        from public.contas_pagar_receber
        where cliente_fornecedor is not null and public.sem_acento(cliente_fornecedor) like v_padrao
        group by cliente_fornecedor, natureza_da_conta
        order by cliente_fornecedor, natureza_da_conta
        limit v_limite
      ) g
    ), '[]'::jsonb) else '[]'::jsonb end,

    'contas', case when p_contas then coalesce((
      select jsonb_agg(to_jsonb(k) order by k.vencimento desc nulls last)
      from (
        select id, natureza_da_conta as natureza, codigo_local, numero,
               cliente_fornecedor as fornecedor, historico, numero_documento as documento,
               data_vencimento as vencimento, mes,
               case when natureza_da_conta = 'pagar' then debito_valor else credito_valor end as valor
        from public.contas_pagar_receber
        where (v_digitos is not null and numero::text = v_digitos)
           or public.sem_acento(numero_documento) like v_padrao
           or public.sem_acento(historico) like v_padrao
        order by data_vencimento desc nulls last
        limit v_limite
      ) k
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.sem_acento(text) from public, anon, authenticated;
revoke all on function public.buscar_no_hub(text, boolean, boolean, boolean, integer) from public, anon, authenticated;
grant execute on function public.sem_acento(text) to service_role;
grant execute on function public.buscar_no_hub(text, boolean, boolean, boolean, integer) to service_role;
