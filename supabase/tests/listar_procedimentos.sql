-- Teste da issue 38: a lista de procedimentos soma o mesmo que o resumo_receita, em cada aba e em cada filtro, nos meses
-- com dados. Só lê. Termina em erro de propósito (rollback). Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  m text;
  a text;
  r record;
  l record;
begin
  for m in select distinct mes from public.recebiveis where visto_na_ultima_sync loop
    foreach a in array array['stella', 'sabin', 'todas'] loop
      select * into r from public.resumo_receita(m, a) where agrupamento = 'total';
      -- Todos: as mesmas linhas e os mesmos totais.
      select * into l from public.listar_procedimentos(m, a, 'todos') limit 1;
      if coalesce(l.total_linhas, 0) <> coalesce(r.linhas, 0)
         or coalesce(l.total_bruto, '0')::numeric <> coalesce(r.bruto, '0')::numeric
         or coalesce(l.total_glosa, '0')::numeric <> coalesce(r.glosa, '0')::numeric
         or coalesce(l.total_recuperado, '0')::numeric <> coalesce(r.recuperado, '0')::numeric then
        falhas := falhas || ' TODOS_' || m || '_' || a;
      end if;
      -- Com glosa: soma toda a glosa do mês; recuperados: todo o recuperado.
      select * into l from public.listar_procedimentos(m, a, 'glosa') limit 1;
      if coalesce(l.total_glosa, '0')::numeric <> coalesce(r.glosa, '0')::numeric then
        falhas := falhas || ' GLOSA_' || m || '_' || a;
      end if;
      select * into l from public.listar_procedimentos(m, a, 'recuperado') limit 1;
      if coalesce(l.total_recuperado, '0')::numeric <> coalesce(r.recuperado, '0')::numeric then
        falhas := falhas || ' RECUPERADO_' || m || '_' || a;
      end if;
    end loop;
  end loop;

  -- Filtro inválido é erro, não lista vazia.
  begin
    perform public.listar_procedimentos('2026-11', 'todas', 'paciente');
    falhas := falhas || ' FILTRO_INVALIDO_ACEITO';
  exception when raise_exception then null;
  end;

  if falhas <> '' then raise exception 'FALHAS:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
