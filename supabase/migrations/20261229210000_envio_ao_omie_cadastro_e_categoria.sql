-- Envio ao Omie (issues 57 e 58): duas correções achadas nos primeiros envios de Sabin, em 29/12/2026.

-- 1. O cadastro que o Hub acabou de criar entra logo no espelho do Omie, sem esperar a leitura seguinte. Antes, o segundo
--    envio do mesmo cliente repetia o UpsertCliente; em Sabin, que não pode alterar cadastro compartilhado, dava erro.
--    A leitura seguinte completa os dados. Registro que já existe mantém os dados que tem.
create or replace function public.registrar_cadastro_criado_no_omie(p_app text, p_integracao text, p_codigo_omie text, p_nome text,
                                                                    p_usuario uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.omie_registros (app, tipo, codigo_omie, codigo_integracao, descricao, dados)
  values (p_app, 'cliente', p_codigo_omie, p_integracao, p_nome,
          jsonb_build_object('codigo_cliente_omie', p_codigo_omie, 'codigo_cliente_integracao', p_integracao,
                             'razao_social', p_nome))
  on conflict (app, tipo, codigo_omie) do update
     set codigo_integracao = excluded.codigo_integracao, excluido = false, ultima_leitura = now();

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'cadastro_criado_no_omie', 'omie_registros', p_app || ':' || p_integracao,
          jsonb_build_object('app', p_app, 'codigo_cliente_integracao', p_integracao, 'codigo_omie', p_codigo_omie,
                             'nome', p_nome));
$$;

-- 2. Conta a receber num item de despesa não vai ao Omie: ele recusa a categoria ("Categoria não cadastrada"). Vira falta,
--    e a conta deixa de aparecer como pronta. O resto da função é igual ao que estava.
create or replace function public.prontidao_omie()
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
           c.natureza as v_da_conta, c.natureza_do_plano as v_natureza, c.item as v_item, c.fora as v_fora,
           c.tipo_cliente_fornecedor as v_tipo, nullif(btrim(c.cliente_fornecedor), '') as v_nome
      from public.contas_do_resultado('todas') c
      -- O mesmo que app_da_unidade, numa junção só.
      left join lateral (select x.codigo from public.omie_apps x where c.unidade = any (x.unidades)
                          order by x.codigo limit 1) a on true
  ),
  categoria_ok as materialized (
    select l.natureza as v_natureza, l.item as v_item, k.app as v_app
      from public.categoria_omie_do_item l
      join public.categorias_omie_lancaveis k on k.app = l.app and k.codigo = l.codigo_omie and k.natureza = l.natureza
  ),
  departamento_ok as materialized (
    select d.unidade as v_unidade
      from public.departamento_omie_da_unidade d
     where public.departamento_omie_valido(public.app_da_unidade(d.unidade), d.codigo_omie)
  ),
  conta_corrente_ok as materialized (
    select d.unidade as v_unidade
      from public.conta_corrente_omie_da_unidade d
     where public.conta_corrente_omie_valida(public.app_da_unidade(d.unidade), d.codigo_omie)
  )
  select c.v_id, c.v_unidade, c.v_app, c.v_natureza, c.v_item, c.v_fora,
         case when c.v_fora then '{}'::text[] else array_remove(array[
           case when c.v_app is null then 'unidade' end,
           case when c.v_app is not null and not exists (select 1 from categoria_ok k
                                                          where k.v_natureza = c.v_natureza and k.v_item = c.v_item
                                                            and k.v_app = c.v_app) then 'categoria' end,
           case when c.v_da_conta = 'receber' and c.v_natureza = 'pagar' then 'categoria_de_despesa' end,
           case when c.v_app is not null and not exists (select 1 from departamento_ok d where d.v_unidade = c.v_unidade)
                then 'departamento' end,
           case when c.v_app is not null and not exists (select 1 from conta_corrente_ok d where d.v_unidade = c.v_unidade)
                then 'conta_corrente' end,
           case when c.v_tipo is distinct from 'Paciente' and c.v_nome is null then 'cliente' end
         ], null) end
    from contas c;
end;
$$;

-- "create or replace" mantém as permissões; repetidas aqui para a função nunca ficar aberta ao navegador.
revoke execute on function public.registrar_cadastro_criado_no_omie(text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.prontidao_omie() from public, anon, authenticated;
grant execute on function public.registrar_cadastro_criado_no_omie(text, text, text, text, uuid) to service_role;
grant execute on function public.prontidao_omie() to service_role;
