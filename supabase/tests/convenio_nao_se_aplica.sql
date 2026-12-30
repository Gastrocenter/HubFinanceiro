-- Teste da issue 59: convênio "Não se aplica" e inativo não avisam. Termina em erro de propósito (rollback).
-- Esperado: "TESTE_OK".
do $$
declare
  falhas text := '';
  n integer;
  v_ids bigint[];
  v_a bigint;
  v_admin uuid := (select id from auth.users limit 1);
begin
  perform public.aplicar_plano_de_cadastro('TESTE_U59', 'convenio', $j${"criar":[
    {"codigoOrigem":"1","nome":"Direto ao Médico A","ativo":true,"unidade":null},
    {"codigoOrigem":"2","nome":"Direto ao Médico B","ativo":true,"unidade":null},
    {"codigoOrigem":"3","nome":"Plano Inativo","ativo":false,"unidade":null},
    {"codigoOrigem":"4","nome":"Plano da Stella","ativo":true,"unidade":"stella"}]}$j$);
  perform public.conferir_convenios_sem_unidade();
  select count(*) into n from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U59' and estado = 'aberta';
  if n <> 2 then falhas := falhas || ' INATIVO_AVISOU_' || n; end if;

  select array_agg(id) into v_ids from public.de_para where empresa = 'TESTE_U59';
  select id into v_a from public.de_para where empresa = 'TESTE_U59' and codigo_origem = '1';
  -- Marca os três sem unidade; o da Stella fica como está.
  n := public.marcar_convenios_sem_unidade(v_ids, v_admin);
  if n <> 3 then falhas := falhas || ' MARCOU_' || n; end if;
  if (select c.unidade from public.convenios c join public.de_para d on d.convenio_id = c.id
       where d.empresa = 'TESTE_U59' and d.codigo_origem = '4') is distinct from 'stella' then falhas := falhas || ' MEXEU_NA_STELLA'; end if;
  select count(*) into n from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U59' and estado = 'aberta';
  if n <> 0 then falhas := falhas || ' MARCADO_AVISOU_' || n; end if;
  select count(*) into n from public.auditoria where acao = 'unidade_do_convenio_alterada' and detalhes ->> 'empresa' = 'TESTE_U59' and detalhes ->> 'depois' = 'nao_se_aplica';
  if n <> 3 then falhas := falhas || ' AUDITORIA_' || n; end if;
  if public.marcar_convenios_sem_unidade(v_ids, v_admin) <> 0 then falhas := falhas || ' MARCOU_DE_NOVO'; end if;

  -- "Sem unidade" desfaz a marcação e volta a avisar; escolher a unidade também desfaz, e fecha.
  perform public.definir_unidade_do_convenio(v_a, null, v_admin);
  select count(*) into n from public.pendencias where tipo = 'convenio_sem_unidade' and empresa = 'TESTE_U59' and estado = 'aberta';
  if n <> 1 then falhas := falhas || ' NAO_VOLTOU_A_AVISAR_' || n; end if;
  perform public.marcar_convenios_sem_unidade(array[v_a], v_admin);
  perform public.definir_unidade_do_convenio(v_a, 'sabin', v_admin);
  if not exists (select 1 from public.convenios c join public.de_para d on d.convenio_id = c.id
                  where d.id = v_a and c.unidade = 'sabin' and not c.unidade_nao_se_aplica) then falhas := falhas || ' ESCOLHER_NAO_DESFEZ'; end if;

  if falhas <> '' then raise exception 'TESTE_FALHOU:%', falhas; end if;
  raise exception 'TESTE_OK';
end;
$$;
