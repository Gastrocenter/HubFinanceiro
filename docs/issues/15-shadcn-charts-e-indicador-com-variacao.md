# 15 — Padrão visual: shadcn charts e indicador com variação

Status: ready-for-agent

**Tipo:** AFK · **Depende de:** 12 · **Origem:** sessão de perguntas com o usuário em 28/11/2026

## O que construir
A base visual dos gráficos e números do painel.

- Adotar os gráficos do shadcn (Recharts). **Sem Three.js nem gráficos 3D** (decisão de 28/11/2026): perspectiva e oclusão distorcem a leitura dos valores.
- Passar o gráfico "Receita líquida por mês" do painel de barras feitas à mão para Recharts. Ele mantém o tooltip com o valor exato, o clique que abre o mês e as listras no mês em andamento.
- O tile de indicador ganha a **variação** contra o mês de comparação da issue 12 (por exemplo "+8% vs out"), em valor e em percentual, com cor e ícone que não dependem só da cor.
- Os valores continuam somados em numeric exato no banco (ADR-0004). O gráfico só recebe o número para desenhar, e o tooltip mostra o valor formatado a partir da soma exata.

## Critérios de aceite
- [ ] Gráfico de receita em Recharts, com o mesmo conteúdo e acessibilidade do atual (rótulo por barra e navegação por teclado).
- [ ] Cálculo puro da variação, testado: mês de comparação sem valor mostra "—" e nunca divide por zero.
- [ ] Os gráficos funcionam nos temas claro e escuro.
