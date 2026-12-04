-- Issue 42: exportações no formato das planilhas da clínica (docs/specs/planilhas-da-clinica.md, "Modelos de
-- exportação" e D6).

-- 1. Nome comparável: sem acento, sem diferença de maiúsculas e de espaços. Para casar o mesmo fornecedor ou médico
--    escrito de jeitos diferentes (o ProDoctor e a planilha do Omie da clínica).
create function public.nome_comparavel(p_nome text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(lower(translate(coalesce(p_nome, ''),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')), '\s+', ' ', 'g'));
$$;

-- 2. O código de integração de cada cadastro no Omie (D6): F### para fornecedor, M### para médico. Nasce uma vez e
--    nunca é recalculado, para a importação no Omie reconhecer o mesmo cadastro (decisão do usuário em 03/12/2026: os
--    códigos já usados na planilha da clínica são reaproveitados). Só nome e código; nada de CPF ou CNPJ.
create table public.codigos_de_integracao (
  prefixo text not null check (prefixo in ('F', 'M')),
  nome_comparavel text not null check (nome_comparavel <> ''),
  nome text not null,
  numero integer not null check (numero > 0),
  criado_em timestamptz not null default now(),
  primary key (prefixo, nome_comparavel),
  unique (prefixo, numero)
);
alter table public.codigos_de_integracao enable row level security;
revoke all on public.codigos_de_integracao from public, anon, authenticated;

-- Os códigos destes nomes, criando os que faltam na sequência do prefixo (depois do maior já usado), em ordem
-- alfabética. Idempotente: chamar de novo devolve os mesmos códigos.
create function public.codigos_de_integracao(p_prefixo text, p_nomes text[])
returns table (nome text, codigo text)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_novos integer;
begin
  if p_prefixo is null or p_prefixo not in ('F', 'M') then
    raise exception 'prefixo inválido: %', coalesce(p_prefixo, 'null');
  end if;
  perform pg_advisory_xact_lock(hashtext('codigos_de_integracao:' || p_prefixo));

  with pedidos as (
    select distinct on (public.nome_comparavel(n)) public.nome_comparavel(n) as v_chave, btrim(n) as v_nome
      from unnest(coalesce(p_nomes, '{}')) n
     where public.nome_comparavel(n) <> ''
     order by public.nome_comparavel(n), btrim(n)
  ),
  faltam as (
    select p.* from pedidos p
     where not exists (select 1 from public.codigos_de_integracao c where c.prefixo = p_prefixo and c.nome_comparavel = p.v_chave)
  ),
  novos as (
    insert into public.codigos_de_integracao (prefixo, nome_comparavel, nome, numero)
    select p_prefixo, f.v_chave, f.v_nome,
           coalesce((select max(c.numero) from public.codigos_de_integracao c where c.prefixo = p_prefixo), 0)
             + row_number() over (order by f.v_chave)
      from faltam f
    returning 1
  )
  select count(*) into v_novos from novos;

  if v_novos > 0 then
    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('codigos_de_integracao_criados', 'codigos_de_integracao', p_prefixo, jsonb_build_object('novos', v_novos));
  end if;

  return query
  select btrim(n), p_prefixo || lpad(c.numero::text, 3, '0')
    from unnest(coalesce(p_nomes, '{}')) n
    join public.codigos_de_integracao c on c.prefixo = p_prefixo and c.nome_comparavel = public.nome_comparavel(n)
   where public.nome_comparavel(n) <> '';
end;
$$;

-- 3. A categoria do Hub mais usada de cada fornecedor no período (pelas contas pagas e em aberto, sem as que ficam fora
--    do resultado), para a observação "Categoria: …" do cadastro no Omie. Empate: a de maior valor.
create function public.categoria_principal_dos_fornecedores(p_de date, p_ate date)
returns table (nome text, categoria text)
language sql
stable
set search_path = ''
as $$
  select distinct on (public.nome_comparavel(c.cliente_fornecedor)) btrim(c.cliente_fornecedor), c.categoria
    from public.contas_do_resultado('todas') c
   where not c.fora and c.natureza = 'pagar' and nullif(btrim(c.cliente_fornecedor), '') is not null
     and c.tipo_cliente_fornecedor in ('Fornecedor', 'Prestador de Serviço')
     and ((c.efetivada and c.data_efetivacao between p_de and p_ate) or c.aberta)
   group by public.nome_comparavel(c.cliente_fornecedor), btrim(c.cliente_fornecedor), c.categoria
   order by public.nome_comparavel(c.cliente_fornecedor), count(*) desc, sum(c.valor) desc, c.categoria;
$$;

-- 4. Os movimentos do período no layout da aba "PGR e REC" da planilha da clínica: o que foi pago ou recebido, com o
--    vencimento, a quitação, a conta corrente, o item do plano, a unidade e o grupo do DRE (a coluna CUSTEIO). A
--    transferência e a abertura/fechamento de caixa aparecem (são movimento), como na planilha. Sem paciente e sem
--    histórico: não há fornecedor nem OBS1. `p_conta` filtra uma conta corrente.
create function public.movimentos_do_periodo(p_aba text, p_de date, p_ate date, p_conta text default null)
returns table (id bigint, data_vencimento date, data_efetivacao date, natureza text, valor text, conta text, item text,
               unidade text, grupo text, fora boolean)
language sql
stable
set search_path = ''
as $$
  select c.id, c.data_vencimento, c.data_efetivacao, c.natureza, c.valor::text,
         coalesce(nullif(btrim(c.conta), ''), 'Sem conta'), c.item, c.unidade,
         case when c.fora then coalesce(c.motivo, 'Transferência') else coalesce(g.nome, 'Sem grupo do DRE') end,
         c.fora
    from public.contas_do_resultado(p_aba) c
    left join public.grupo_do_item gi on gi.natureza = c.natureza_do_plano and gi.item = c.item
    left join public.grupos_do_dre g on g.slug = gi.grupo
   where c.efetivada and c.data_efetivacao between p_de and p_ate
     and (p_conta is null or coalesce(nullif(btrim(c.conta), ''), 'Sem conta') = p_conta)
   order by c.data_efetivacao, c.id;
$$;

revoke execute on function public.nome_comparavel(text) from public, anon, authenticated;
grant execute on function public.nome_comparavel(text) to service_role;
revoke execute on function public.codigos_de_integracao(text, text[]) from public, anon, authenticated;
grant execute on function public.codigos_de_integracao(text, text[]) to service_role;
revoke execute on function public.categoria_principal_dos_fornecedores(date, date) from public, anon, authenticated;
grant execute on function public.categoria_principal_dos_fornecedores(date, date) to service_role;
revoke execute on function public.movimentos_do_periodo(text, date, date, text) from public, anon, authenticated;
grant execute on function public.movimentos_do_periodo(text, date, date, text) to service_role;
