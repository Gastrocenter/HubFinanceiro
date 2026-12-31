---
status: accepted
---
# O nome do paciente passa a ser guardado na conta e aparece nas telas de Contas e no Omie

Em 31/12/2026 o usuário decidiu quebrar parte da ADR-0005: o nome do paciente é essencial para passar a informação ao Omie e para quem cobra, e todos os usuários do Hub já aceitaram um termo de uso conforme a LGPD.

## Decision

1. **Guardar o nome.** A conta de tipo Paciente grava o nome em `cliente_fornecedor`. Histórico e número do documento do paciente continuam nulos (trazem outros dados dele, como o nome nas taxas de cartão e a guia). A constraint `contas_sem_dado_de_paciente` foi afrouxada só para o nome (migration `20261231100000_nome_do_paciente_na_conta.sql`).
2. **Mostrar nas telas de Contas.** A coluna Fornecedor/Cliente mostra o nome real onde antes aparecia "Paciente". Quem vê Contas vê o nome; não há permissão nova.
3. **Omie.** O título a receber continua no cliente genérico "Paciente particular", sem cadastro por paciente, e o nome vai só na observação ("Paciente: ..."). A origem guardada em `omie_envios` e a chave de integração não mudam.
4. **Fora do assistente.** O assistente continua sem receber nome de paciente (ADR-0007): a ferramenta de contas em aberto troca o nome por "Paciente".
5. **O resto da ADR-0005 vale.** O payload bruto de exportação continua apagado em 120 dias; o parser continua copiando campo a campo; as tabelas continuam fechadas ao navegador.

## Consequences

- O nome só aparece nas contas que o ProDoctor reenviar. A sincronização relê as contas dentro da janela de 90 dias; as mais antigas ficam sem nome.
- Exportações CSV de contas passam a levar o nome do paciente na coluna do fornecedor (o histórico continua vazio).
- O nome de paciente que chega ao Omie fica fora do controle do Hub: a retenção lá é do Omie.
