# 24 — Conector de leitura do Omie (dois apps)

Status: ready-for-human

**Fechada em 2026-12-04.** Primeira varredura real sem erro nos dois apps. O critério do título pelo webhook e pela varredura está coberto só pelos testes: os dois Omie ainda não têm títulos (ver comentário de 04/12).

**Tipo:** AFK depois das credenciais (HITL: alguém cria os dois apps no Omie) · **Depende de:** 09, 23 · **Origem:** ADR-0003 e ADR-0006

## Contexto
Primeiro passo que toca o Omie. Só leitura: nada é escrito no Omie nesta issue. Segue o mesmo caminho do conector do ProDoctor: payload bruto primeiro, depois a normalização.

## O que construir
- **Cadastro de apps:** cada unidade aponta para o seu app. Hoje são dois (Stella Central com a TNI, e Albert Sabin), mas outro CNPJ entra sem mudar código.
  - A chave e o segredo ficam como segredos da Vercel, um par por app.
  - ~~O token do Omie vale 24 h e é renovado pelo `refresh_token`.~~ Corrigido em 04/12/2026: a API do Omie não usa token nem `refresh_token`. Cada chamada leva `app_key` e `app_secret`.
- **Leitura:** categorias, departamentos, clientes e fornecedores, contas correntes, contas a pagar e a receber, e movimentos (`financas/mf`).
  - A leitura é paginada em 50, numa fila com controle de ritmo, e respeita os erros de limite do Omie (`425`, `429`).
- **Webhook:** um endereço único, separando o app pelo `appHash`.
  - O Hub responde com 2xx na hora e enfileira. Depois busca o registro com `Consultar` ou `Listar`, porque o webhook só avisa, não é a fonte.
  - Tópicos: contas a pagar e a receber (incluído, alterado, excluído, baixa realizada e cancelada), categorias e departamentos.
- **Varredura diária** pela data de alteração (`dDtAltDe`/`dDtAltAte`), para pegar o que o webhook perder.
- Payload bruto guardado antes de normalizar (ADR-0002). Tabelas novas com RLS ligado e sem policy.
- ~~Os testes usam o app de demonstração do Omie.~~ O Omie não publica credenciais de demonstração. Os testes automáticos usam respostas falsas, e o teste de ponta a ponta usa um app real (ou um "Aplicativo Teste" gratuito, limitado a 100 chamadas por dia).

## Critérios de aceite
- [x] Os dois apps sincronizam categorias, departamentos e clientes, e a conferência mostra a última sincronização de cada um.
- [x] (só nos testes) Um título criado à mão no app de demonstração chega ao Hub pelo webhook e também pela varredura, sem duplicar.
- [x] ~~Token vencido é renovado sozinho.~~ Credencial ausente ou recusada faz o job falhar com a mensagem do Omie, e a falha aparece na tabela de sincronizações da conferência.
- [x] Advisor de segurança sem achado novo.

## Comentários

### Implementação (04/12/2026)
- **Banco:** migration `20261204032141_omie_leitura.sql`.
  - `omie_apps`: stella e sabin, com a data de corte ainda nula.
  - `omie_jobs`: a fila, igual à do ProDoctor e separada dela.
  - `omie_payload_bruto` e `omie_webhook_eventos`: o bruto, guardado antes de qualquer normalização.
  - `omie_registros`: o estado atual de cada registro, com `excluido` marcado e nunca apagado.
  - Teste: `supabase/tests/omie_leitura.sql`.
- **Código:**
  - `src/conectores/omie/`: cliente, serviços, normalização, webhook, execução do job e varredura.
  - `src/sync/fila-omie.ts`: o repositório, a fila e o registro dos avisos.
- **Rotas:**
  - `/api/omie/webhook?token=…`: guarda o aviso, enfileira e responde 200.
  - Agendamentos `sincronizar-omie` (05:30) e `processar-omie` (a cada 15 min).
- **Conferência:** a tabela de sincronizações mostra cada tipo de cada app configurado. Só contam as listagens da varredura.
- **Movimentos** (`financas/mf`): são lidos e ficam só no bruto. A chave para normalizá-los fica para a issue 28, olhando respostas reais.
- **Ritmo:** no máximo 120 chamadas por minuto por app, uma por vez. Limite e bloqueio do Omie (425 e 429) voltam à fila com espera de 5, 10, 20 e 40 min.

### Primeira varredura real (04/12/2026)
- Credenciais e `OMIE_WEBHOOK_TOKEN` na Vercel; webhook cadastrado nos dois apps com os eventos de cadastros, contas a pagar e contas a receber (sem `ContaCorrente.Lancamento` e `Transferencia`). O ping de cada app chegou e foi aceito.
- 14 jobs concluídos sem erro. Por app: 142 categorias, 1 departamento, 2 contas correntes; zero clientes, contas a pagar, contas a receber e movimentos (o Omie devolveu `total_de_registros: 0`).
- Confirmados no bruto real: as listas `departamentos` e `ListarContasCorrentes`, e o envelope das respostas de títulos e movimentos.

### Fica para depois
- Campos de cliente e de título (código, código de integração, `info.dAlt`) e o lugar do código nos eventos de baixa: conferir quando a issue 26 criar os primeiros no Omie.
- Contas correntes trazem a alteração em `data_alt`/`hora_alt`, não em `info`; `alterado_no_omie` fica nulo. Sem efeito hoje (são relidas inteiras todo dia).
- Data de corte de cada app (`omie_apps.data_de_corte`): definir na issue 28, que é quem a usa.
