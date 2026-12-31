-- ADR-0011: o Hub passa a guardar o nome do paciente na conta (cliente_fornecedor), porque o Omie e a cobrança precisam
-- dele e os usuários aceitaram o termo de uso (LGPD). Histórico e número do documento do paciente continuam nulos: trazem
-- outros dados dele (nome nas taxas de cartão, guia). A tabela segue fechada ao navegador (RLS forçado, sem policy).
-- A lista de tipos é a mesma de TIPOS_COM_NOME e TIPO_PACIENTE em src/contas/ler-contas.ts.

alter table public.contas_pagar_receber drop constraint contas_sem_dado_de_paciente;
alter table public.contas_pagar_receber add constraint contas_sem_dado_de_paciente check (
  tipo_cliente_fornecedor in ('Fornecedor', 'Convênio', 'Prestador de Serviço')
  or (historico is null and numero_documento is null
      and (cliente_fornecedor is null or tipo_cliente_fornecedor = 'Paciente')));
