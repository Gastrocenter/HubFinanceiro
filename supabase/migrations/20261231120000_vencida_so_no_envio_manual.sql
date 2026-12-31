-- Issue 57 (pedido em 31/12/2026): conta vencida não vai ao Omie pelo envio automático, a pagar ou a receber. Só pelo botão
-- da linha ou por "Enviar todas as prontas". As duas funções são as de antes com esta regra; as permissões não mudam.

create or replace function public.prontos_para_o_automatico()
returns table (chave text, app text, natureza text, origem jsonb)
language sql
stable
set search_path = ''
as $$
  with fila as materialized (
    select t.chave, t.app, t.natureza, t.tipo, t.contas, t.origem
      from public.fila_do_omie() t
     where t.tipo in ('conta', 'taxa_de_cartao') and t.situacao in ('nova', 'erro') and cardinality(t.bloqueios) = 0
       and (t.natureza = 'pagar' or t.tipo = 'conta')
       -- Vencida só vai por alguém (31/12/2026). A que vence hoje ainda vai.
       and t.vencimento >= (now() at time zone 'America/Sao_Paulo')::date
       -- Excluída no Omie por alguém: só volta sozinha se foi aprovada de novo depois disso.
       and not exists (select 1 from public.omie_envios e
                        where e.chave = t.chave and e.excluido_em is not null
                          and not exists (select 1 from public.omie_aprovacoes d
                                           where d.chave = e.chave and d.decisao = 'aprovado' and d.decidido_em > e.excluido_em))
  ),
  resultado as materialized (
    select r.id, r.aberta from public.contas_do_resultado('todas') r
  )
  select f.chave, f.app, f.natureza, f.origem
    from fila f
   where f.natureza = 'receber'
      or (cardinality(f.contas) > 0
          and not exists (
            select 1
              from unnest(f.contas) as x (id)
              left join resultado r on r.id = x.id
             where case when f.tipo = 'conta' then r.aberta is distinct from true
                        else not exists (
                          select 1
                            from public.contas_pagar_receber c
                            join public.contas_pagar_receber v
                              on v.empresa = c.empresa and v.codigo_local = c.codigo_local
                             and v.numero = c.conta_pagar_receber_pai and v.natureza_da_conta = 'receber'
                             and v.visto_na_ultima_sync
                            join resultado rv on rv.id = v.id and not rv.aberta
                           where c.id = x.id) end));
$$;

create or replace function public.reivindicar_envios(p_limite integer, p_posse_segundos integer)
returns table (chave text, origem jsonb, pedido_por uuid)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- O automático não manda conta vencida, nem a que venceu enquanto esperava na fila.
  update public.omie_fila_de_envio f
     set estado = 'descartado', motivo = 'Venceu antes de ir: envie pelo botão.', atualizado_em = now()
   where f.automatico and f.estado = 'pendente'
     and f.origem ->> 'vencimento' < to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');

  update public.omie_fila_de_envio f
     set estado = 'falhou', motivo = coalesce(f.motivo, 'O envio parou no meio três vezes.'), posse_ate = null, atualizado_em = now()
   where f.estado = 'executando' and f.posse_ate < now() and f.tentativas >= 3;

  return query
  with na_vez as (
    select f.chave, f.pedido_por, f.criado_em
      from public.omie_fila_de_envio f
     where (f.estado = 'pendente' and f.disponivel_em <= now()) or (f.estado = 'executando' and f.posse_ate < now())
  ),
  primeiro as (
    select n.pedido_por from na_vez n order by n.criado_em, n.chave limit 1
  ),
  lote as (
    select f.chave
      from public.omie_fila_de_envio f
      join primeiro p on f.pedido_por is not distinct from p.pedido_por
     where (f.estado = 'pendente' and f.disponivel_em <= now()) or (f.estado = 'executando' and f.posse_ate < now())
     order by f.criado_em, f.chave
     limit least(greatest(p_limite, 1), 100)
       for update of f skip locked
  )
  update public.omie_fila_de_envio f
     set estado = 'executando', tentativas = f.tentativas + 1, posse_ate = now() + make_interval(secs => p_posse_segundos),
         atualizado_em = now()
    from lote l
   where f.chave = l.chave
  returning f.chave, f.origem, f.pedido_por;
end;
$$;
