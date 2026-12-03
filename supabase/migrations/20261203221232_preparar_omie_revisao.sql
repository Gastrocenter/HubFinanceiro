-- Revisão da issue 23: a planilha de cadastros somava numa coluna só o que foi efetivado no período e o que está em
-- aberto (de qualquer data), e não batia com nenhuma tela. Agora são colunas separadas: o realizado no período (pela
-- data de efetivação, como o painel) e o que está em aberto (vai para o Omie na fila, issue 26). As unidades vêm como
-- lista, sem texto para desmontar no TypeScript. Muda o tipo de retorno, então a função é recriada.
drop function public.planilha_omie_cadastros(date, date);
create function public.planilha_omie_cadastros(p_de date, p_ate date)
returns table (tipo text, nome text, unidades text[], contas_no_periodo bigint, pago_no_periodo text,
               recebido_no_periodo text, contas_em_aberto bigint, valor_em_aberto text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_de is null or p_ate is null or p_de > p_ate then
    raise exception 'período inválido: % a %', p_de, p_ate;
  end if;
  return query
  with contas as (
    select c.tipo_cliente_fornecedor as v_tipo, btrim(c.cliente_fornecedor) as v_nome, c.unidade, c.natureza, c.valor,
           c.efetivada and c.data_efetivacao between p_de and p_ate as v_no_periodo, c.aberta
      from public.contas_do_resultado('todas') c
     where not c.fora
       and c.tipo_cliente_fornecedor is distinct from 'Paciente'
       and nullif(btrim(c.cliente_fornecedor), '') is not null
  )
  select c.v_tipo, c.v_nome, array_agg(distinct c.unidade order by c.unidade),
         count(*) filter (where c.v_no_periodo),
         coalesce(sum(c.valor) filter (where c.v_no_periodo and c.natureza = 'pagar'), 0)::text,
         coalesce(sum(c.valor) filter (where c.v_no_periodo and c.natureza = 'receber'), 0)::text,
         count(*) filter (where c.aberta),
         coalesce(sum(c.valor) filter (where c.aberta), 0)::text
    from contas c
   where c.v_no_periodo or c.aberta
   group by c.v_tipo, c.v_nome
   order by c.v_tipo, c.v_nome;
end;
$$;

revoke execute on function public.planilha_omie_cadastros(date, date) from public, anon, authenticated;
grant execute on function public.planilha_omie_cadastros(date, date) to service_role;
