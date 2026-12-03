-- Issue 33: DRE gerencial, no formato da aba DRE da planilha da clínica (docs/specs/planilhas-da-clinica.md, D1 e D2).
-- Regime de caixa, por unidade (aba), a partir de out/2026. As linhas são os grupos do plano gerencial da clínica
-- (docs/specs/plano-gerencial.csv), não as categorias do Hub: cada item do plano do ProDoctor se liga a um grupo.

-- 1. Os grupos, na ordem do DRE da planilha. `secao` diz onde o grupo entra no cálculo.
create table public.grupos_do_dre (
  slug text primary key,
  nome text not null unique,
  secao text not null check (secao in ('receita_operacional', 'receita_nao_operacional', 'custo_variavel',
                                       'despesa_variavel', 'despesa', 'investimento', 'retirada', 'fora')),
  ordem integer not null unique
);
alter table public.grupos_do_dre enable row level security;

insert into public.grupos_do_dre (slug, nome, secao, ordem) values
  ('receita_operacional', 'Receita operacional', 'receita_operacional', 1),
  ('receitas_nao_operacionais', 'Receitas não operacionais', 'receita_nao_operacional', 2),
  ('custos_variaveis', 'Custos variáveis', 'custo_variavel', 3),
  ('despesas_variaveis', 'Despesas variáveis', 'despesa_variavel', 4),
  ('despesas_administrativas', 'Despesas administrativas', 'despesa', 5),
  ('despesa_com_pessoal', 'Despesa com pessoal', 'despesa', 6),
  ('despesas_comerciais', 'Despesas comerciais', 'despesa', 7),
  ('despesas_financeiras', 'Despesas financeiras', 'despesa', 8),
  ('manutencao_dos_exames', 'Manutenção e gastos gerais dos exames', 'despesa', 9),
  ('manutencao_do_imobilizado', 'Manutenção do imobilizado', 'despesa', 10),
  ('despesas_tributarias', 'Despesas tributárias e taxas', 'despesa', 11),
  ('investimento', 'Investimento', 'investimento', 12),
  ('custos_irrecuperaveis', 'Custos irrecuperáveis (empréstimos)', 'investimento', 13),
  ('retirada', 'Retirada', 'retirada', 14),
  ('transferencia', 'Transferência', 'fora', 15);

-- 2. A ligação do item do plano do ProDoctor (sem o sufixo da unidade, como em categoria_do_item) ao grupo.
create table public.grupo_do_item (
  natureza text not null check (natureza in ('pagar', 'receber')),
  item text not null check (item <> '' and item = public.item_sem_unidade(item)),
  grupo text not null references public.grupos_do_dre (slug) on delete restrict,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (natureza, item)
);
create index grupo_do_item_grupo_idx on public.grupo_do_item (grupo);
alter table public.grupo_do_item enable row level security;

-- Carga inicial (03/12/2026): o nome do item casado com o plano gerencial sem acento e sem "Receitas sobre", mais as
-- ligações que a própria planilha mostra (ex.: "Agência de Marketing" é a "Agência de Propaganda"; CO2 e kit de
-- colonoscopia e plasma de argônio são linhas de receita operacional do DRE da Filial). Os itens de dúvida
-- (Endovenosos, Intramusculares, Tirzepatida, BIA, Sobreaviso) ficam sem grupo e viram pendência.
insert into public.grupo_do_item (natureza, item, grupo) values
  ('pagar', 'Agência De Marketing', 'despesas_comerciais'),
  ('pagar', 'Alimentação CMOI', 'despesa_com_pessoal'),
  ('pagar', 'Aluguel', 'despesas_administrativas'),
  ('pagar', 'Anuidade Cartão Gastrocenter', 'despesas_financeiras'),
  ('pagar', 'Aplicações Financeiras', 'investimento'),
  ('pagar', 'Artes Gráficas', 'despesas_administrativas'),
  ('pagar', 'Assiduidade', 'despesa_com_pessoal'),
  ('pagar', 'Assinaturas Jornais e Revistas', 'despesas_comerciais'),
  ('pagar', 'Assistência Médica Co-Participação', 'despesa_com_pessoal'),
  ('pagar', 'Assistência Médica Mensalidade', 'despesa_com_pessoal'),
  ('pagar', 'Assistência Médica Mensalidade (Upgrade E Dependentes)', 'despesa_com_pessoal'),
  ('pagar', 'Assistência Odontológica Mensalidade', 'despesa_com_pessoal'),
  ('pagar', 'Brindes e Presentes para Parceiros', 'despesas_comerciais'),
  ('pagar', 'Capacitação', 'despesa_com_pessoal'),
  ('pagar', 'Condomínio', 'despesas_administrativas'),
  ('pagar', 'Confraternização', 'despesas_administrativas'),
  ('pagar', 'Conselhos', 'despesas_tributarias'),
  ('pagar', 'Consultores', 'despesas_administrativas'),
  ('pagar', 'Contadores', 'despesas_administrativas'),
  ('pagar', 'Correios', 'despesas_administrativas'),
  ('pagar', 'Custo dos MAT/MED Terapia Nutricional Injetável', 'custos_variaveis'),
  ('pagar', 'Custo dos Materiais e Medicamentos', 'custos_variaveis'),
  ('pagar', 'DESPESA COM MANUTENÇÃO E GASTOS GERAIS RELATIVOS AOS EXAMES', 'manutencao_dos_exames'),
  ('pagar', 'Dedetização', 'despesas_administrativas'),
  ('pagar', 'Deflator de Produção Unimed', 'despesas_variaveis'),
  ('pagar', 'Despachantes', 'despesas_administrativas'),
  ('pagar', 'Despesas Financeiras sobre a Venda', 'despesas_variaveis'),
  ('pagar', 'Despesas com Processos Judiciais', 'despesas_administrativas'),
  ('pagar', 'Devolução de Venda', 'despesas_variaveis'),
  ('pagar', 'Distribuição de Lucros', 'retirada'),
  ('pagar', 'Décimo Terceiro CMOI', 'despesa_com_pessoal'),
  ('pagar', 'EPI', 'manutencao_dos_exames'),
  ('pagar', 'Empréstimo Funcionárias', 'despesa_com_pessoal'),
  ('pagar', 'Energia Elétrica', 'despesas_administrativas'),
  ('pagar', 'Estagiários', 'despesa_com_pessoal'),
  ('pagar', 'Esterilização/Outros', 'manutencao_dos_exames'),
  ('pagar', 'FGTS CMOI', 'despesa_com_pessoal'),
  ('pagar', 'Frete de Compra', 'custos_variaveis'),
  ('pagar', 'Férias CMOI', 'despesa_com_pessoal'),
  ('pagar', 'Hardware', 'despesas_administrativas'),
  ('pagar', 'ICMS / Diferença de Alíquota', 'despesas_variaveis'),
  ('pagar', 'INSS CMOI', 'despesa_com_pessoal'),
  ('pagar', 'INVESTIMENTO', 'investimento'),
  ('pagar', 'IOF', 'despesas_financeiras'),
  ('pagar', 'IPTU', 'despesas_tributarias'),
  ('pagar', 'IPVA', 'despesas_tributarias'),
  ('pagar', 'IRPF', 'despesa_com_pessoal'),
  ('pagar', 'ISSQN', 'despesas_variaveis'),
  ('pagar', 'ISSQN - Retido na Fonte', 'despesas_variaveis'),
  ('pagar', 'Insalubridade', 'despesa_com_pessoal'),
  ('pagar', 'Internet e Telefone', 'despesas_administrativas'),
  ('pagar', 'Investimentos Eletrônicos', 'investimento'),
  ('pagar', 'Investimentos Imobilizado', 'investimento'),
  ('pagar', 'Investimentos Mão de Obra', 'investimento'),
  ('pagar', 'Investimentos Móveis e Outros', 'investimento'),
  ('pagar', 'Investimentos em Equipamentos', 'investimento'),
  ('pagar', 'Lanches/Compras Mercado', 'despesas_administrativas'),
  ('pagar', 'Lavanderia', 'manutencao_dos_exames'),
  ('pagar', 'Manutenção Corretiva', 'manutencao_dos_exames'),
  ('pagar', 'Manutenção Preventiva', 'manutencao_dos_exames'),
  ('pagar', 'Material de Escritório', 'despesas_administrativas'),
  ('pagar', 'Material de Limpeza', 'despesas_administrativas'),
  ('pagar', 'Moto Entrega', 'despesas_administrativas'),
  ('pagar', 'Mídia Digital', 'despesas_comerciais'),
  ('pagar', 'Mídia Tradicional', 'despesas_comerciais'),
  ('pagar', 'Outras Despesas Administrativas', 'despesas_administrativas'),
  ('pagar', 'Outras Despesas Financeiras', 'despesas_financeiras'),
  ('pagar', 'Outras Despesas com Imobilizado', 'manutencao_do_imobilizado'),
  ('pagar', 'Outros Encargos CMOI', 'despesa_com_pessoal'),
  ('pagar', 'PIS/COFINS/CSLL/IRPJ', 'despesas_variaveis'),
  ('pagar', 'PIS/COFINS/CSLL/IRPJ- Retido na Fonte', 'despesas_variaveis'),
  ('pagar', 'Pagamentos de Empréstimos', 'custos_irrecuperaveis'),
  ('pagar', 'Pintura Material', 'manutencao_do_imobilizado'),
  ('pagar', 'Pintura Mão de Obra', 'manutencao_do_imobilizado'),
  ('pagar', 'Prêmios CMOI', 'despesa_com_pessoal'),
  ('pagar', 'RETIRADA', 'retirada'),
  ('pagar', 'Repasse Honorários Médicos', 'custos_variaveis'),
  ('pagar', 'Repasse Insumos e Honorários Unidade Sabin', 'custos_variaveis'),
  ('pagar', 'Repasse Insumos e Honorários Unidade TNI', 'custos_variaveis'),
  ('pagar', 'Repasse Solicitantes', 'despesas_variaveis'),
  ('pagar', 'Repasse Terapia Nutricional Injetável', 'custos_variaveis'),
  ('pagar', 'Rescisão', 'despesa_com_pessoal'),
  ('pagar', 'Retirada Pró-Labore', 'retirada'),
  ('pagar', 'Salários CMOI', 'despesa_com_pessoal'),
  ('pagar', 'Saúde Ocupacional', 'despesa_com_pessoal'),
  ('pagar', 'Seguros e Alarmes', 'despesas_administrativas'),
  ('pagar', 'Serviços de Terceiros - Jurídicos', 'despesas_administrativas'),
  ('pagar', 'Sindicatos', 'despesas_administrativas'),
  ('pagar', 'Software', 'despesas_administrativas'),
  ('pagar', 'Tarifas Bancárias', 'despesas_financeiras'),
  ('pagar', 'Taxa de Cartão sobre a Venda', 'despesas_variaveis'),
  ('pagar', 'Taxa de Incêndio', 'despesas_tributarias'),
  ('pagar', 'Termometros/Esfigmo/Lençol De Papel/Garrote/Perfex', 'manutencao_dos_exames'),
  ('pagar', 'Transf', 'transferencia'),
  ('pagar', 'Uniformes', 'despesa_com_pessoal'),
  ('pagar', 'Vale Transporte CMOI', 'despesa_com_pessoal'),
  ('pagar', 'Água', 'despesas_administrativas'),
  ('receber', 'Impostos e Contribuições Recuperados', 'receitas_nao_operacionais'),
  ('receber', 'RECEITA OPERACIONAL', 'receita_operacional'),
  ('receber', 'Receitas Acompanhamento Nutricional', 'receita_operacional'),
  ('receber', 'Receitas Aplicação de Plasma de Agônio', 'receita_operacional'),
  ('receber', 'Receitas Aplicações Financeiras', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Balão Intragástrico', 'receita_operacional'),
  ('receber', 'Receitas CO2 na Colonoscopia', 'receita_operacional'),
  ('receber', 'Receitas CPRE', 'receita_operacional'),
  ('receber', 'Receitas Colonoscopia', 'receita_operacional'),
  ('receber', 'Receitas Consultas', 'receita_operacional'),
  ('receber', 'Receitas Despesas pagas pela Filial ref. a Matriz', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Despesas pagas pela Matriz ref. a Filial', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Despesas pagas pela Matriz ref. a TNI', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Dilatação de Esôfago/Estômago/Duodeno', 'receita_operacional'),
  ('receber', 'Receitas Endoscopia', 'receita_operacional'),
  ('receber', 'Receitas Enteroscopia', 'receita_operacional'),
  ('receber', 'Receitas Exames Diversos', 'receita_operacional'),
  ('receber', 'Receitas Gastrostomia', 'receita_operacional'),
  ('receber', 'Receitas Guia de Honorário Individual', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Kit de Colonoscopia', 'receita_operacional'),
  ('receber', 'Receitas Ligadura Elástica', 'receita_operacional'),
  ('receber', 'Receitas Manometria', 'receita_operacional'),
  ('receber', 'Receitas Manometria Anorretal', 'receita_operacional'),
  ('receber', 'Receitas Manometria Esofágica', 'receita_operacional'),
  ('receber', 'Receitas Máquinas e Equipamentos', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Passagem de Sonda Naso Enteral', 'receita_operacional'),
  ('receber', 'Receitas Repasse Gastrocenter (28%)', 'receita_operacional'),
  ('receber', 'Receitas Retossigmoidoscopia', 'receita_operacional'),
  ('receber', 'Receitas Terapia Nutricional Injetável', 'receitas_nao_operacionais'),
  ('receber', 'Receitas Testes Respiratório', 'receita_operacional'),
  ('receber', 'Receitas de Aluguel De Sala', 'receitas_nao_operacionais'),
  ('receber', 'Receitas pH-Metria', 'receita_operacional');

-- 3. contas_do_resultado continua o ÚNICO lugar das exclusões. Ela passa a devolver também o item (sem o sufixo da
--    unidade) e a natureza do plano, no fim, para o DRE ligar a conta ao grupo. Mesmo corpo de
--    20261203223027_fluxo_relatorios_e_contas_correntes.sql, mais as duas colunas.
drop function public.contas_do_resultado(text);
create function public.contas_do_resultado(p_aba text)
returns table (natureza text, aberta boolean, efetivada boolean, data_vencimento date, data_efetivacao date,
               unidade text, categoria_id bigint, categoria text, categoria_slug text, motivo text, fora boolean,
               abaixo_da_linha boolean, valor numeric, cliente_fornecedor text, tipo_cliente_fornecedor text,
               id bigint, numero text, conta text, forma_efetivacao text, item text, natureza_do_plano text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.validar_aba(p_aba);
  return query
  with contas as materialized (
    select c.id, c.numero, c.conta, c.forma_efetivacao, c.situacao, c.data_vencimento, c.data_efetivacao,
           c.grupo_receita_despesa as v_codigo, c.nome_grupo_receita_despesa as v_nome,
           case when c.situacao in ('PAGA', 'RECEBIDA')
                then coalesce(c.debito_valor_efetivacao, 0) + coalesce(c.credito_valor_efetivacao, 0)
                else coalesce(c.debito_valor, 0) + coalesce(c.credito_valor, 0) end as v_valor,
           c.cliente_fornecedor as v_cliente, c.tipo_cliente_fornecedor as v_tipo
      from public.contas_pagar_receber c
     where c.visto_na_ultima_sync
       and c.situacao in ('PAGAR', 'PAGA', 'RECEBER', 'RECEBIDA')
  ),
  base as materialized (
    select public.natureza_da_conta(c.situacao) as v_natureza, c.situacao, c.data_vencimento, c.data_efetivacao,
           public.unidade_do_plano(c.v_codigo) as v_unidade,
           split_part(btrim(c.v_codigo), '.', 1) as v_raiz,
           public.natureza_do_plano(c.v_codigo) as v_natureza_do_plano,
           public.item_sem_unidade(c.v_nome) as v_item,
           c.v_valor, c.v_cliente, c.v_tipo, c.id, c.numero, c.conta, c.forma_efetivacao
      from contas c
     where p_aba = 'todas' or public.unidade_do_plano(c.v_codigo) = p_aba
  ),
  ligacoes as materialized (
    select ci.natureza as v_natureza_do_plano, ci.item as v_item, cat.id as v_categoria_id, cat.nome as v_categoria,
           public.slug_da_categoria(cat.nome) as v_slug
      from public.categoria_do_item ci
      join public.categorias cat on cat.id = ci.categoria_id
  ),
  marcada as (
    select b.*, l.v_categoria_id, coalesce(l.v_categoria, 'Sem categoria') as v_categoria,
           coalesce(l.v_slug, 'sem-categoria') as v_slug,
           b.v_raiz = '0' or coalesce(l.v_slug in ('transferencia', 'transicao-de-sistema'), false) as v_fora,
           b.v_raiz <> '0' and coalesce(l.v_slug in ('investimento', 'retirada'), false) as v_abaixo
      from base b
      left join ligacoes l on l.v_natureza_do_plano = b.v_natureza_do_plano and l.v_item = b.v_item
  )
  select m.v_natureza, m.situacao in ('PAGAR', 'RECEBER'), m.situacao in ('PAGA', 'RECEBIDA'), m.data_vencimento,
         m.data_efetivacao, m.v_unidade, m.v_categoria_id, m.v_categoria, m.v_slug,
         case when m.v_raiz = '0' then 'Abertura e fechamento de caixa' when m.v_fora or m.v_abaixo then m.v_categoria end,
         m.v_fora, m.v_abaixo, m.v_valor, m.v_cliente, m.v_tipo, m.id, m.numero, m.conta, m.forma_efetivacao, m.v_item, m.v_natureza_do_plano
    from marcada m;
end;
$$;

-- 4. O DRE do período (issue 33): o realizado de cada mês (pela data de efetivação), sem o que fica fora do resultado,
--    por grupo do DRE, item e natureza. Grupo nulo = item ainda sem grupo.
create function public.dre_do_periodo(p_aba text, p_mes_de text, p_mes_ate text)
returns table (mes text, grupo text, item text, natureza text, contas bigint, total text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_mes_de !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_ate !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_mes_de > p_mes_ate then
    raise exception 'período inválido: % a %', coalesce(p_mes_de, 'null'), coalesce(p_mes_ate, 'null');
  end if;
  return query
  select to_char(c.data_efetivacao, 'YYYY-MM'), g.grupo, c.item, c.natureza, count(*), sum(c.valor)::text
    from public.contas_do_resultado(p_aba) c
    left join public.grupo_do_item g on g.natureza = c.natureza_do_plano and g.item = c.item
   where c.efetivada and not c.fora and to_char(c.data_efetivacao, 'YYYY-MM') between p_mes_de and p_mes_ate
   group by 1, 2, 3, 4
   order by 1, 2, 3, 4;
end;
$$;

-- 5. As contas de um valor do DRE (um grupo, ou um item dele, num mês), para a tela abrir o que soma cada número.
--    Sem paciente: o nome vira o tipo ("Paciente"). `p_grupo` = 'sem-grupo' para os itens ainda sem grupo.
create function public.contas_do_dre(p_aba text, p_mes text, p_grupo text, p_item text default null)
returns table (id bigint, data_efetivacao date, data_vencimento date, natureza text, numero text, item text,
               fornecedor text, valor text)
language sql
stable
set search_path = ''
as $$
  select c.id, c.data_efetivacao, c.data_vencimento, c.natureza, c.numero, c.item,
         case when c.tipo_cliente_fornecedor = 'Paciente' then 'Paciente'
              else coalesce(nullif(btrim(c.cliente_fornecedor), ''), c.tipo_cliente_fornecedor) end,
         c.valor::text
    from public.contas_do_resultado(p_aba) c
    left join public.grupo_do_item g on g.natureza = c.natureza_do_plano and g.item = c.item
   where c.efetivada and not c.fora and to_char(c.data_efetivacao, 'YYYY-MM') = p_mes
     and coalesce(g.grupo, 'sem-grupo') = p_grupo and (p_item is null or c.item = p_item)
   order by c.data_efetivacao, c.id;
$$;

-- 6. Liga (ou desliga, com p_grupo nulo) um item a um grupo do DRE. Mesmas checagens de definir_categoria_do_item, e
--    toda mudança vai para a auditoria. Devolve se mudou.
create function public.definir_grupo_do_item(p_natureza text, p_item text, p_grupo text, p_usuario uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_antes text;
begin
  if p_natureza is null or p_natureza not in ('pagar', 'receber') then
    raise exception 'natureza inválida: %', coalesce(p_natureza, 'null');
  end if;
  if p_item is null or p_item = '' or p_item is distinct from public.item_sem_unidade(p_item) then
    raise exception 'item inválido: %', coalesce(p_item, 'null');
  end if;
  if not exists (select 1 from public.plano_financeiro p
                  where p.tipo = 'grupo_receita_despesa' and public.natureza_do_plano(p.codigo) = p_natureza
                    and public.item_sem_unidade(p.nome) = p_item)
     and not exists (select 1 from public.contas_pagar_receber c
                      where public.natureza_do_plano(c.grupo_receita_despesa) = p_natureza
                        and public.item_sem_unidade(c.nome_grupo_receita_despesa) = p_item) then
    raise exception 'o item "%" não está no plano financeiro nem em conta', p_item;
  end if;
  if p_grupo is not null and not exists (select 1 from public.grupos_do_dre g where g.slug = p_grupo) then
    raise exception 'grupo do DRE inexistente: %', p_grupo;
  end if;

  select l.grupo into v_antes from public.grupo_do_item l where l.natureza = p_natureza and l.item = p_item for update;
  if v_antes is not distinct from p_grupo then return false; end if;

  if p_grupo is null then
    delete from public.grupo_do_item where natureza = p_natureza and item = p_item;
  else
    insert into public.grupo_do_item (natureza, item, grupo) values (p_natureza, p_item, p_grupo)
    on conflict (natureza, item) do update set grupo = excluded.grupo, atualizado_em = now();
  end if;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'grupo_do_dre_alterado', 'grupo_do_item', p_natureza || ':' || p_item,
          jsonb_build_object('natureza', p_natureza, 'item', p_item, 'antes', v_antes, 'depois', p_grupo));
  return true;
end;
$$;

-- 7. Item usado em conta (fora da raiz 0, da transferência e da transição de sistema) sem grupo do DRE vira pendência;
--    o que ganhou grupo fecha a sua. Como conferir_itens_sem_categoria: idempotente, chamada depois da sync e da tela.
create function public.conferir_itens_sem_grupo_do_dre()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_novas integer;
  v_resolvidas integer;
begin
  perform pg_advisory_xact_lock(hashtext('conferir_itens_sem_grupo_do_dre'));

  with usados as (
    select c.empresa, public.natureza_do_plano(c.grupo_receita_despesa) as natureza,
           public.item_sem_unidade(c.nome_grupo_receita_despesa) as item, min(c.grupo_receita_despesa) as grupo
      from public.contas_pagar_receber c
     where c.visto_na_ultima_sync and split_part(btrim(c.grupo_receita_despesa), '.', 1) <> '0'
     group by 1, 2, 3
  ),
  sem_grupo as (
    select u.* from usados u
     where u.natureza is not null and u.item <> ''
       and not exists (select 1 from public.grupo_do_item g where g.natureza = u.natureza and g.item = u.item)
       and not exists (select 1 from public.categoria_do_item ci join public.categorias cat on cat.id = ci.categoria_id
                        where ci.natureza = u.natureza and ci.item = u.item
                          and public.slug_da_categoria(cat.nome) in ('transferencia', 'transicao-de-sistema'))
  ),
  novas as (
    insert into public.pendencias (tipo, empresa, referencia, descricao, detalhes)
    select 'item_sem_grupo_do_dre', s.empresa, s.natureza || ':' || s.item, 'Item do plano financeiro sem grupo do DRE',
           jsonb_build_object('natureza', s.natureza, 'item', s.item, 'grupo', s.grupo)
      from sem_grupo s
     where not exists (select 1 from public.pendencias p
                        where p.tipo = 'item_sem_grupo_do_dre' and p.empresa = s.empresa
                          and p.referencia = s.natureza || ':' || s.item and p.estado = 'aberta')
    returning 1
  ),
  resolvidas as (
    update public.pendencias p
       set estado = 'resolvida', resolvido_em = now()
     where p.tipo = 'item_sem_grupo_do_dre' and p.estado = 'aberta'
       and not exists (select 1 from sem_grupo s where s.empresa = p.empresa and s.natureza || ':' || s.item = p.referencia)
    returning 1
  )
  select (select count(*) from novas), (select count(*) from resolvidas) into v_novas, v_resolvidas;

  if v_novas + v_resolvidas > 0 then
    insert into public.auditoria (acao, entidade, entidade_id, detalhes)
    values ('itens_sem_grupo_do_dre_conferidos', 'pendencias', 'item_sem_grupo_do_dre',
            jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas));
  end if;
  return jsonb_build_object('novas', v_novas, 'resolvidas', v_resolvidas);
end;
$$;

-- 8. A pendência de item sem grupo do DRE, como a de item sem categoria, fecha ligando o item, não à mão. Igual à
--    versão de 20261201022412_unidade_do_convenio.sql, mais essa recusa.
create or replace function public.resolver_pendencia(p_id bigint, p_usuario uuid, p_justificativa text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.pendencias;
  v_justificativa text := btrim(coalesce(p_justificativa, ''));
begin
  if v_justificativa = '' then
    raise exception 'resolver pendência exige justificativa';
  end if;
  if length(v_justificativa) > 1000 then
    raise exception 'justificativa com mais de 1000 caracteres';
  end if;

  select * into v from public.pendencias where id = p_id for update;
  if not found then
    raise exception 'pendência % não existe', p_id;
  end if;
  if v.estado <> 'aberta' then
    raise exception 'pendência % não está aberta', p_id;
  end if;
  if v.tipo ~ '_(sem_par|ambiguo)$' then
    raise exception 'pendência de de-para fecha corrigindo o cadastro, não à mão';
  end if;
  if v.tipo = 'item_sem_categoria' then
    raise exception 'pendência de item sem categoria fecha ligando o item a uma categoria, não à mão';
  end if;
  if v.tipo = 'item_sem_grupo_do_dre' then
    raise exception 'pendência de item sem grupo do DRE fecha ligando o item a um grupo, não à mão';
  end if;
  if v.tipo = 'convenio_sem_unidade' then
    raise exception 'pendência de convênio sem unidade fecha escolhendo a unidade em Cadastros, não à mão';
  end if;

  update public.pendencias
     set estado = 'resolvida', resolvido_em = now(), resolvido_por = p_usuario, justificativa = v_justificativa
   where id = p_id;

  insert into public.auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_usuario, 'pendencia_resolvida', 'pendencias', p_id::text,
          jsonb_build_object('tipo', v.tipo, 'empresa', v.empresa, 'referencia', v.referencia,
                             'justificativa', v_justificativa));
end;
$$;

revoke execute on function public.contas_do_resultado(text) from public, anon, authenticated;
grant execute on function public.contas_do_resultado(text) to service_role;
revoke execute on function public.dre_do_periodo(text, text, text) from public, anon, authenticated;
grant execute on function public.dre_do_periodo(text, text, text) to service_role;
revoke execute on function public.contas_do_dre(text, text, text, text) from public, anon, authenticated;
grant execute on function public.contas_do_dre(text, text, text, text) to service_role;
revoke execute on function public.definir_grupo_do_item(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.definir_grupo_do_item(text, text, text, uuid) to service_role;
revoke execute on function public.conferir_itens_sem_grupo_do_dre() from public, anon, authenticated;
grant execute on function public.conferir_itens_sem_grupo_do_dre() to service_role;

select public.conferir_itens_sem_grupo_do_dre();
