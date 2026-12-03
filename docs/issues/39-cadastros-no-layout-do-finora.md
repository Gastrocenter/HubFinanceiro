# 39 — Cadastros no layout do finora

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 05, 11, 13 · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O finora junta os cadastros numa tela só, com abas em pílula (`js/pages/cadastros.js`): clientes, fornecedores, plano de contas e centros de custo, cada um com busca. No Hub, os cadastros estão espalhados: profissionais e convênios (de-para) em `/cadastros`, categorias em `/cadastros/categorias` e Preparar Omie em outra rota.

## O que construir
- **Pílulas no topo de `/cadastros`:** Profissionais, Convênios, Fornecedores e Categorias.
  - Cada pílula é uma rota, para o link funcionar e o voltar do navegador também.
  - Preparar Omie fica como botão no canto, só para admin.
- **Fornecedores** (aba nova, só leitura): os nomes de fornecedor e de prestador das contas, com o número de contas e o total de 12 meses. É a mesma consulta da planilha de cadastros do Omie (`planilha_omie_cadastros`), sem paciente.
- **Busca** em cada aba, no endereço.
- **O que já existe** (revisar de-para, marcar médico, unidade do convênio, editar categoria) continua igual, só no layout novo.

## Fora
- Criar, editar ou excluir cliente e fornecedor: isso continua no ProDoctor (e depois no Omie, issue 25).
- Centros de custo: não existem no ProDoctor.

## Critérios de aceite
- [ ] As rotas antigas (`/cadastros/categorias`) continuam abrindo, agora com a pílula certa marcada.
- [ ] A aba Fornecedores soma o mesmo que a planilha de fornecedores do Preparar Omie.
- [ ] Menu e busca rápida apontam para as abas.
