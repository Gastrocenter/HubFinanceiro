# 24 — Conector de leitura do Omie (dois apps)

Status: ready-for-agent

**Tipo:** AFK depois das credenciais (HITL: alguém cria os dois apps no Omie) · **Depende de:** 09, 23 · **Origem:** ADR-0003 e ADR-0006

## Contexto
Primeiro passo que toca o Omie. Só leitura: nada é escrito no Omie nesta issue. Segue o mesmo caminho do conector do ProDoctor: payload bruto primeiro, depois a normalização.

## O que construir
- **Cadastro de apps:** cada unidade aponta para o seu app. Hoje são dois (Stella Central com a TNI, e Albert Sabin), mas outro CNPJ entra sem mudar código.
  - A chave e o segredo ficam como segredos da Vercel, um par por app.
  - O token do Omie vale 24 h e é renovado pelo `refresh_token`.
- **Leitura:** categorias, departamentos, clientes e fornecedores, contas correntes, contas a pagar e a receber, e movimentos (`financas/mf`).
  - A leitura é paginada em 50, numa fila com controle de ritmo, e respeita os erros de limite do Omie (`425`, `429`).
- **Webhook:** um endereço único, separando o app pelo `appHash`.
  - O Hub responde com 2xx na hora e enfileira. Depois busca o registro com `Consultar` ou `Listar`, porque o webhook só avisa, não é a fonte.
  - Tópicos: contas a pagar e a receber (incluído, alterado, excluído, baixa realizada e cancelada), categorias e departamentos.
- **Varredura diária** pela data de alteração (`dDtAltDe`/`dDtAltAte`), para pegar o que o webhook perder.
- Payload bruto guardado antes de normalizar (ADR-0002). Tabelas novas com RLS ligado e sem policy.
- Os testes usam o app de demonstração do Omie, porque ele não tem ambiente de teste.

## Critérios de aceite
- [ ] Os dois apps sincronizam categorias, departamentos e clientes, e a conferência mostra a última sincronização de cada um.
- [ ] Um título criado à mão no app de demonstração chega ao Hub pelo webhook e também pela varredura, sem duplicar.
- [ ] Token vencido é renovado sozinho; falha de renovação vira pendência na conferência.
- [ ] Advisor de segurança sem achado novo.
