-- Issue 51, correção de 17/12/2026: `repasses_do_mes_no_omie` lia `auth.users` para dar o nome de quem decidiu, e o
-- service_role não lê essa tabela ("permission denied for table users"), o que derrubava a tela de repasses em todo
-- mês. Agora devolve o id de quem decidiu em `decidido_por`; o nome vem do Auth no servidor, como na Auditoria.
create or replace function public.repasses_do_mes_no_omie(p_mes text)
returns table (chave text, profissional_id bigint, unidade text, app text, valor numeric, bloqueios text[], situacao text,
               erro text, codigo_omie text, envio_ligado boolean, decisao text, motivo text, decidido_em timestamptz,
               decidido_por text)
language sql
stable
set search_path = ''
as $$
  select t.chave, substring(t.chave from '^HUB-RPM-[A-Z]+-([0-9]+)-')::bigint, t.unidade, t.app, t.valor, t.bloqueios,
         t.situacao, t.erro, t.codigo_omie, t.envio_ligado, d.decisao, d.motivo, d.decidido_em, d.usuario_id::text
    from public.titulos_do_omie() t
    left join lateral (select a.decisao, a.motivo, a.decidido_em, a.usuario_id from public.omie_aprovacoes a
                        where a.chave = t.chave order by a.id desc limit 1) d on true
   where t.tipo = 'repasse' and t.chave like 'HUB-RPM-%-' || replace(p_mes, '-', '');
$$;
