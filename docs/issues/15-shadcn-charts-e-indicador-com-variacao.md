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
- [x] Cálculo puro da variação, testado: mês de comparação sem valor mostra "—" e nunca divide por zero.
- [ ] Os gráficos funcionam nos temas claro e escuro.

## Comments

**Implementação (01/12/2026).**
- `recharts@3.8.0` e `src/components/ui/chart.tsx` do registro do shadcn (radix-nova). O `shadcn add` falhou porque o `~/.npmrc` do usuário tem `allow-scripts`, que o npm 11 recusa em instalação do projeto. O Recharts foi instalado com `npm_config_allow_scripts=` só naquele comando, e o componente foi copiado do `shadcn view chart`.
- Gráfico "Receita líquida por mês" em Recharts (`painel/barras-de-receita.tsx`):
  - o tooltip mostra o valor exato, formatado da soma no banco;
  - o clique em qualquer ponto da coluna abre o mês;
  - o mês em andamento aparece com listras (padrão SVG);
  - o valor negativo desenha barra zerada, e o positivo pequeno tem 2 px no mínimo;
  - o gráfico recebe centavos inteiros, só para a altura. A exceção está anotada em CODING_STANDARDS.
  - O teclado e o leitor de tela usam um link por barra, com o valor no rótulo e à vista no foco, como no gráfico antigo. O desenho fica fora da ordem de foco.
  - A tabela "Ver como tabela" continua.
  - `src/dominio/grafico.ts`, que calculava as alturas à mão, saiu.
- Variação (`src/dominio/variacao.ts`):
  - é calculada em centavos bigint;
  - o percentual é sobre o tamanho do comparado, arredondado ao inteiro, com o meio arredondado para longe do zero;
  - comparado em zero dá percentual "—", e mês comparado sem dado dá "—" inteiro.
- Tiles de receita e de repasse do painel:
  - mostram "+8% (+R$ 74,07) vs out 2026" com seta e sinal (−). A cor do ícone só reforça, e há texto para o leitor de tela.
  - As cores `--tile-alta` e `--tile-queda` passam de 3:1 nos oito fundos de tile, claros e escuros.
  - No mês em andamento, a variação diz "parcial".
  - Os tiles mostram o último mês com dado, como antes. A comparação do endereço só vale quando o `mes` do endereço é o mesmo do tile; senão, o tile compara com o mês anterior a ele (`comparacaoDoMes`). O controle de período no painel é da issue 16.

**Em aberto.**
- Não verificado no navegador (o Hub exige login): o gráfico nos temas claro e escuro, o tooltip, o clique e os links por teclado. Por isso o primeiro e o terceiro critérios ficam abertos até a conferência na tela.
