# 29 — Tela de usuários (convidar, dar perfil e desativar)

Status: ready-for-human

**Tipo:** AFK + verificação manual no app · **Depende de:** 02 · **Origem:** conversa de 01/12/2026

## Problema
Hoje criar acesso é manual: usuário no Supabase Auth e a linha em `perfis_usuarios` pelo SQL Editor. Quem não tem o dashboard não consegue dar acesso a ninguém — e o acesso da Raíssa e da Sabrina para a validação da issue 09 depende disso. A permissão `gerenciar_usuarios` existe desde a issue 02 e nenhuma tela a usa.

## O que construir
- **Tela `/admin/usuarios`**, só para quem tem `gerenciar_usuarios` (hoje, só admin). Item novo na seção **Controle** do menu (`src/dominio/menu.ts`) e na busca rápida (⌘K).
- **Lista** de usuários: e-mail, perfis, estado e último acesso. Estado é derivado de `perfis_usuarios`, sem tabela nova:
  - **ativo**: pelo menos um perfil com `ativo = true` — é o que `carregarSessao` exige hoje;
  - **desativado**: tem perfil, nenhum ativo;
  - **sem perfil**: usuário existe no Auth e não tem nenhuma linha — entra, mas cai em `/sem-acesso`. A tela mostra isso escrito, porque é o erro mais comum.
- **Convidar por e-mail** (`auth.admin.inviteUserByEmail`, com `redirectTo` para `/login`). Quem recebe define a própria senha. Alternativa na mesma tela: **criar com senha** e entregar por fora, para quando o e-mail não chegar.
- **Perfis**: marcar e desmarcar cada um dos quatro. Desmarcar é `ativo = false` (não apaga a linha); marcar é `ativo = true`, criando a linha se não existir. Um usuário pode acumular perfis, como já vale nas regras.
- **Desativar e reativar** o acesso: desativar liga `ativo = false` em todos os perfis; reativar pede quais perfis voltam (não ressuscita todos sozinho).
- **Auditoria** em cada ação, no mesmo formato da issue 02: `usuario_convidado`, `usuario_criado`, `perfil_concedido`, `perfil_revogado`, `usuario_desativado`, `usuario_reativado` — com quais perfis entraram ou saíram em `detalhes`.
- **Não se trancar para fora**: o admin não consegue tirar o próprio `admin` nem se desativar se for o último admin ativo. A tela explica o bloqueio em vez de sumir com o botão.
- **Sem tela no Supabase**: as ações falam com o Auth e com `perfis_usuarios` pelo `criarClienteAdmin()` (`src/lib/supabase/admin.ts`), que já é server-only. Nada de chave no navegador.

## Decisões
- **Sem tabela nova na v1.** "Desativado" é ausência de perfil ativo. Se depois for preciso separar "nunca teve acesso" de "teve e perdeu", aí entra uma tabela de bloqueio — não antes.
- **A permissão é conferida em cada ação**, não só na página: a tela esconde, mas quem decide é o servidor, como manda o `exigirAcesso`.
- **Quem não tem perfil não é criado pelo app em produção sem convite**: o usuário do Auth nasce com e-mail confirmado (convite) ou com senha definida pelo admin, nunca com auto-cadastro público.

## A verificar ao começar
- Se o SMTP do Supabase entrega o convite de verdade (o serviço padrão tem limite baixo e cai em spam). Se não entregar, o caminho principal passa a ser "criar com senha" e o convite fica como opção.
- Se `inviteUserByEmail` para um e-mail que já existe devolve erro tratável, para a tela não mostrar falha onde o usuário já está cadastrado.

## Critérios de aceite
- [ ] Admin convida um e-mail novo, o convite chega, a pessoa define a senha e entra no painel com o perfil dado na hora.
- [ ] Usuário criado sem perfil entra e cai em `/sem-acesso`, e a tela de usuários mostra "sem perfil".
- [ ] Tirar o último perfil de um usuário tira o acesso no mesmo instante, sem reiniciar nada.
- [ ] Admin não consegue se desativar nem tirar o próprio `admin` quando é o último admin ativo.
- [ ] Toda ação da tela aparece na auditoria com quem fez e o que mudou.
- [ ] Usuário sem `gerenciar_usuarios` não abre a rota nem consegue chamar a ação (o servidor recusa, não só esconde).
- [ ] Raíssa e Sabrina criadas pela tela e acessando o painel — fecha o acesso que a issue 09 precisa.

## Comments

**01/12/2026 — implementação.** Tela, menu, busca, RPC `definir_perfis_do_usuario` (auditoria e guarda do último admin na mesma transação) e teste SQL escritos; `npm run check` verde.

Desvios do texto acima, decididos na revisão:

- O convite aponta para **`/convite`**, não `/login`: é a tela nova que troca o token do convite por sessão e pede a senha. Sem ela, o link caía numa página que não lê o token e o critério "a pessoa define a senha e entra" não fechava.
- Perfis são **opcionais na criação** (o texto de "Convidar por e-mail" não os exige), para o estado "sem perfil" ser alcançável pela própria tela e não só pelo dashboard.

Pendente de verificação manual/banco: aplicar a migration, rodar `supabase/tests/usuarios_do_hub.sql` (esperado `TESTE_OK`) e o advisor, conferir entrega do SMTP e o erro de e-mail já cadastrado, e criar Raíssa e Sabrina. Antes do primeiro convite, cadastrar `<origem>/convite` nas **Redirect URLs** do Supabase (Authentication → URL Configuration), senão o link cai na Site URL.

**09/12/2026 — integrada ao main.** Os commits da branch `issue-29-usuarios` entraram no `main` atual. Conflitos só no menu, no teste do menu e no teste de isolamento: ficaram as duas versões. O painel foi redesenhado depois, e o atalho que ganharia a descrição de "Usuários" não existe mais.
- Migration aplicada como `20261209045536_usuarios_do_hub.sql`. `supabase/tests/usuarios_do_hub.sql` deu `TESTE_OK`: o teste agora cria o primeiro admin direto na tabela, porque a função recusa quem ainda não é admin. Advisor sem alerta novo.

Falta, e precisa de alguém no app:
1. Cadastrar `https://<domínio do Hub>/convite` nas **Redirect URLs** do Supabase (Authentication → URL Configuration).
2. Mandar um convite de teste e ver se o e-mail chega (SMTP padrão do Supabase). Se não chegar, usar "criar com senha".
3. Criar Raíssa e Sabrina pela tela.

**09/12/2026 — nome, seletor e "Minha conta" (pedido do usuário).**
- **Nome:** é obrigatório ao criar usuário e fica no próprio login (`user_metadata.nome`), sem tabela nova. A lista, o menu da conta e a auditoria mostram o nome; o e-mail fica embaixo. Quem foi criado antes aparece com o e-mail e "sem nome", e o admin dá o nome pelo botão "Dar nome". Ação auditada: `usuario_renomeado`.
- **Seletor (radio) de todo o Hub:** marcado agora é contorno escuro com bolinha escura no centro (antes era círculo cheio com bolinha clara).
- **Minha conta (`/conta`, no menu da conta):** qualquer pessoa com acesso troca o próprio nome e a própria senha. A senha atual é conferida no servidor antes da troca. Auditado: `senha_alterada` e `senha_alteracao_recusada` (a senha nunca entra na auditoria).
- **Esqueceu a senha? (09/12/2026):** o botão do login troca o formulário por "Digite seu e-mail" e pede ao Supabase o e-mail de redefinição. A resposta é sempre a mesma, exista ou não a conta. O link abre `/login/redefinir`, a mesma tela do convite com outro texto, e só aceita a sessão que veio do link (`type=recovery`). Auditado: `senha_redefinicao_pedida` e `senha_redefinida`. **Configurar:** `https://<domínio do Hub>/login/redefinir` nas Redirect URLs do Supabase, junto com `/convite`.
- **Excluir usuário (09/12/2026):** botão de lixeira em cada linha, só para quem tem `gerenciar_usuarios` (admin), conferido no servidor. Ninguém exclui a si mesmo nem o último admin ativo; o diálogo explica o bloqueio. Para confirmar, digita-se o e-mail da pessoa. A ação tira os perfis (com a função do banco) e usa a **exclusão suave** do Supabase (`deleteUser(id, true)`). A exclusão definitiva não serve: a auditoria só aceita inserção, e o `on delete set null` dela travaria a exclusão de quem já entrou no Hub. O login deixa de existir e o e-mail fica livre; a auditoria continua apontando para quem fez. Auditado: `usuario_excluido`, com nome, e-mail e perfis.
