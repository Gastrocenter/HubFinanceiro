-- /conferencia estourava os 8 s do PostgREST. O Postgres embutia a CTE `conferidos` no select final e refazia
-- conferir_*_do_job a cada campo lido de `c` (8,9 s). Materializada, cada job é conferido uma vez (0,47 s).
-- Só entra a palavra `materialized`; o resto é a definição de 20261126141118_contas_revisao.sql.
create or replace function public.integridade_das_exportacoes()
returns table (empresa text, job_id bigint, rota text, mes text, concluido_em timestamptz, linhas_bruto bigint,
               linhas_hub bigint, total_bruto text, total_hub text, titulos_bruto bigint, titulos_hub bigint,
               total_titulos text, bate boolean)
language sql
stable
set search_path = ''
as $$
  with ultimos as (
    select distinct on (j.empresa, j.rota, m.mes) j.id, j.empresa, j.rota, m.mes, j.concluido_em
      from public.sync_jobs j
      cross join lateral (
        select substring(j.corpo -> 'periodo' ->> 'dataInicial' from 7 for 4) || '-' ||
               substring(j.corpo -> 'periodo' ->> 'dataInicial' from 4 for 2) as mes) m
     where j.estado = 'concluido'
       and j.concluido_em > now() - interval '119 days'
       and j.rota in ('/api/v1/Exportacoes/ProcedimentosContasPacientes', '/api/v1/Exportacoes/Repasses',
                      '/api/v1/Exportacoes/ContasPagarReceber')
     order by j.empresa, j.rota, m.mes, j.concluido_em desc, j.id desc
  ),
  conferidos as materialized (
    select u.id, u.empresa, u.rota, u.mes, u.concluido_em,
           case u.rota
             when '/api/v1/Exportacoes/Repasses' then public.conferir_repasse_do_job(u.id)
             when '/api/v1/Exportacoes/ContasPagarReceber' then public.conferir_contas_do_job(u.id)
             else public.conferir_receita_do_job(u.id) end as c
      from ultimos u
  )
  select x.empresa, x.id, x.rota, x.mes, x.concluido_em,
         (x.c ->> 'linhas_bruto')::bigint, (x.c ->> 'linhas_hub')::bigint, x.c ->> 'total_bruto', x.c ->> 'total_hub',
         (x.c ->> 'titulos_bruto')::bigint, (x.c ->> 'titulos_hub')::bigint, x.c ->> 'total_titulos',
         (x.c ->> 'linhas_bruto') = (x.c ->> 'linhas_hub')
           and (x.c ->> 'total_bruto')::numeric = (x.c ->> 'total_hub')::numeric
           -- Repasse: os títulos também batem com o bruto (quantidade e soma exata).
           and (not (x.c ? 'titulos_bruto')
                or ((x.c ->> 'titulos_bruto') = (x.c ->> 'titulos_hub')
                    and (x.c ->> 'total_titulos')::numeric = (x.c ->> 'total_bruto')::numeric))
           -- Contas: crédito, débito e efetivado batem cada um, e nada do bruto é de outro mês de inclusão.
           and (not (x.c ? 'credito_bruto')
                or ((x.c ->> 'credito_bruto')::numeric = (x.c ->> 'credito_hub')::numeric
                    and (x.c ->> 'debito_bruto')::numeric = (x.c ->> 'debito_hub')::numeric
                    and (x.c ->> 'efetivado_bruto')::numeric = (x.c ->> 'efetivado_hub')::numeric
                    and (x.c ->> 'linhas_fora_do_mes')::bigint = 0))
    from conferidos x
   order by x.empresa, x.rota, x.mes desc;
$$;
