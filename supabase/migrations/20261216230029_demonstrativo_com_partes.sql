-- Issue 49: o extrato do repasse explica cada linha. Além do que já devolvia, o demonstrativo traz a parte do médico,
-- a parte da clínica e a glosa do recebível ligado. Na Unimed, "valor_repassado" é menos a parte da clínica (issue 44,
-- docs/convenios/unimed.md); com as duas partes, a linha fecha na tela.
-- As colunas novas vão no fim, para o código em produção continuar lendo as antigas até o deploy.
-- Trocar o retorno de uma função exige apagá-la e criá-la de novo.

drop function public.demonstrativo_de_repasse(text, text, bigint, text);

create function public.demonstrativo_de_repasse(p_mes text, p_aba text, p_profissional_id bigint,
                                                p_nome_origem text default null)
returns table (numero_repasse text, data_repasse date, data date, procedimento text, convenio text, funcao text,
               base_bruta text, imposto text, valor_repassado text,
               parte_medico text, parte_clinica text, glosa text, recuperado text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  select t.numero_repasse, t.data_repasse, rp.data,
         coalesce(nullif(btrim(rp.descricao_procedimento), ''), rp.codigo_procedimento, '—'),
         coalesce(c.nome, nullif(btrim(rp.nome_convenio_origem), ''), 'Sem convênio'), rp.funcao_repasse,
         coalesce(rp.base_calculo_bruto, 0)::text, coalesce(rp.valor_imposto, 0)::text,
         coalesce(rp.valor_repassado, 0)::text,
         coalesce(rp.valor_repassado_medico, 0)::text, coalesce(rp.valor_repassado_clinica, 0)::text,
         coalesce(rc.valor_glosa, 0)::text, coalesce(rc.valor_recuperado, 0)::text
    from public.titulos_repasse t
    join public.repasses rp on rp.empresa = t.empresa and rp.numero_repasse = t.numero_repasse
                           and rp.nome_profissional_origem = t.nome_profissional_origem and rp.visto_na_ultima_sync
    left join public.convenios c on c.id = rp.convenio_id
    left join public.recebiveis rc on rc.id = rp.recebivel_id
   where t.mes = p_mes and t.ativo
     and (case when p_profissional_id is not null then t.profissional_id = p_profissional_id
               else t.profissional_id is null and t.nome_profissional_origem = p_nome_origem end)
     and (p_aba = 'todas' or public.convenio_na_aba(c.unidade, p_aba))
   order by t.data_repasse, t.numero_repasse, rp.data, rp.id;
end;
$$;

revoke execute on function public.demonstrativo_de_repasse(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.demonstrativo_de_repasse(text, text, bigint, text) to service_role;
