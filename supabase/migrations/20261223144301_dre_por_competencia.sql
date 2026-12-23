-- Issue 50: o DRE por competência, ao lado do DRE de caixa (`dre_do_periodo`), com as mesmas colunas, para o
-- `montarDre` montar os dois. Regras decididas com o Yuri em 23/12/2026 (docs/issues/50 e docs/convenios):
-- 1. Receita da produção: o líquido (bruto − glosa + recuperado) dos procedimentos no mês do atendimento, numa linha só,
--    porque a produção não diz a linha do DRE de cada procedimento.
--    - Fica fora o "Pagto Direto para o Médico": ainda está em aberto se é receita da clínica.
--    - A Unimed entra como está: a produção dela já é só a parte da clínica, e o honorário vai da Unimed direto ao
--      médico.
--    - O pacote entra cheio no mês do protocolo (as sessões vêm zeradas da exportação).
-- 2. Repasse Honorários Médicos: o `valor_repassado_medico` dos repasses no mês do atendimento (`repasses.data`), sem a
--    Unimed. Quem paga o médico ali é a Unimed; e o desconto negativo dela não entra, porque a parte da clínica já está
--    na produção.
-- 3. O resto das contas entra no mês da inclusão, efetivada ou em aberto: despesas, os outros repasses, a transferência
--    entre unidades, prefeituras, aluguel de sala. Saem as contas que a produção e o repasse já contam: as de convênio
--    e paciente a receber nos grupos de receita (ou sem grupo), e as do item Repasse Honorários Médicos.
create or replace function public.dre_por_competencia(p_aba text, p_mes_de text, p_mes_ate text)
returns table(mes text, grupo text, item text, natureza text, contas bigint, total text)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
begin
  if p_mes_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_de > p_mes_ate then
    raise exception 'período inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  with producao as (
    select r.mes, count(*) as n, sum(coalesce(r.valor_total, 0) - coalesce(r.valor_glosa, 0) + coalesce(r.valor_recuperado, 0)) as v
      from public.recebiveis r
      left join public.convenios c on c.id = r.convenio_id
     where r.visto_na_ultima_sync
       and r.mes between p_mes_de and p_mes_ate
       and public.convenio_na_aba(c.unidade, p_aba)
       and coalesce(c.nome, '') not ilike '%pagto direto%'
     group by r.mes
  ),
  repasse as (
    select to_char(rp.data, 'YYYY-MM') as mes, count(*) as n, sum(coalesce(rp.valor_repassado_medico, 0)) as v
      from public.repasses rp
      left join public.convenios c on c.id = rp.convenio_id
     where rp.visto_na_ultima_sync
       and to_char(rp.data, 'YYYY-MM') between p_mes_de and p_mes_ate
       and public.convenio_na_aba(c.unidade, p_aba)
       and coalesce(c.nome, rp.nome_convenio_origem, '') not ilike '%unimed%'
     group by 1
  ),
  contas as (
    select to_char(k.data_inclusao, 'YYYY-MM') as mes, g.grupo, c.item, c.natureza, count(*) as n, sum(c.valor) as v
      from public.contas_do_resultado(p_aba) c
      join public.contas_pagar_receber k on k.id = c.id
      left join public.grupo_do_item g on g.natureza = c.natureza_do_plano and g.item = c.item
     where not c.fora
       and to_char(k.data_inclusao, 'YYYY-MM') between p_mes_de and p_mes_ate
       and not (c.natureza = 'receber' and c.tipo_cliente_fornecedor in ('Convênio', 'Paciente')
                and coalesce(g.grupo, 'receita_operacional') in ('receita_operacional', 'receitas_nao_operacionais'))
       and not (c.natureza = 'pagar' and c.item = 'Repasse Honorários Médicos')
     group by 1, 2, 3, 4
  )
  select p.mes, 'receita_operacional'::text, 'Receita da produção'::text, 'receber'::text, p.n, p.v::text from producao p
  union all
  select r.mes,
         (select g.grupo from public.grupo_do_item g where g.item = 'Repasse Honorários Médicos' order by g.natureza limit 1),
         'Repasse Honorários Médicos'::text, 'pagar'::text, r.n, r.v::text
    from repasse r
  union all
  select k.mes, k.grupo, k.item, k.natureza, k.n, k.v::text from contas k
  order by 1, 2, 3, 4;
end;
$function$;

-- Os procedimentos de cada mês nos convênios em que a clínica paga o médico (sem Unimed e sem pagamento direto), e
-- quantos ainda não têm repasse: o DRE por competência marca o mês como parcial e mostra esse número, sem estimar.
create or replace function public.producao_sem_repasse(p_aba text, p_mes_de text, p_mes_ate text)
returns table(mes text, procedimentos bigint, sem_repasse bigint)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
begin
  if p_mes_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_de > p_mes_ate then
    raise exception 'período inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  select r.mes, count(*),
         count(*) filter (where not exists (
           select 1 from public.repasses rp
            where rp.visto_na_ultima_sync and rp.empresa = r.empresa and rp.conta = r.conta and rp.linha = r.linha))
    from public.recebiveis r
    left join public.convenios c on c.id = r.convenio_id
   where r.visto_na_ultima_sync
     and r.mes between p_mes_de and p_mes_ate
     and public.convenio_na_aba(c.unidade, p_aba)
     and coalesce(c.nome, '') not ilike '%pagto direto%'
     and coalesce(c.nome, '') not ilike '%unimed%'
   group by r.mes
   order by r.mes;
end;
$function$;

revoke all on function public.dre_por_competencia(text, text, text) from public, anon, authenticated;
revoke all on function public.producao_sem_repasse(text, text, text) from public, anon, authenticated;
grant execute on function public.dre_por_competencia(text, text, text) to service_role;
grant execute on function public.producao_sem_repasse(text, text, text) to service_role;
