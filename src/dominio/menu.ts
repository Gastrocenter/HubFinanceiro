import { temPermissao, type Acao, type Perfil } from "./permissoes";

export type ItemDoMenu = { rotulo: string; href: string; acao: Acao };
export type SecaoDoMenu = { titulo: string; itens: ItemDoMenu[] };
export type PassoDaTrilha = { rotulo: string; href?: string };

/**
 * As telas do Hub, na ordem do menu (29/12/2026): o dinheiro que entra e sai e o resultado; o que a clínica produziu e os
 * relatórios. A manutenção do Hub fica em `CONFIGURACOES`. Cada tela só aparece para quem tem a permissão que a página exige.
 */
const MENU: readonly SecaoDoMenu[] = [
  {
    titulo: "Início",
    itens: [
      // O Painel e os Indicadores numa tela só (issue 54). Cada bloco confere a permissão da tela dona.
      { rotulo: "Dashboard", href: "/dashboard", acao: "acessar_painel" },
      // Chat de leitura sobre os dados do Hub (issue 43). A página revalida cada permissão por ferramenta.
      { rotulo: "Assistente", href: "/assistente", acao: "usar_assistente" },
    ],
  },
  {
    titulo: "Financeiro",
    itens: [
      // Páginas separadas (issue 11, D-1); `/contas` redireciona para "a pagar".
      { rotulo: "Contas a pagar", href: "/contas/pagar", acao: "ver_contas" },
      { rotulo: "Contas a receber", href: "/contas/receber", acao: "ver_contas" },
      // O extrato do Omie contra as contas do Hub (issue 56, ADR-0009). Ver segue as contas; conciliar pede `conciliar`.
      { rotulo: "Conciliação", href: "/conciliacao", acao: "ver_contas" },
      // O DRE gerencial no formato da planilha da clínica (issue 33).
      { rotulo: "DRE gerencial", href: "/dre", acao: "ver_contas" },
    ],
  },
  {
    titulo: "Clínica",
    itens: [
      { rotulo: "Receita", href: "/receita", acao: "ver_receita" },
      // Produção por médico e por convênio (issues 35 e 36): a mesma receita, por outro corte.
      { rotulo: "Médicos", href: "/medicos", acao: "ver_receita" },
      { rotulo: "Convênios", href: "/convenios", acao: "ver_receita" },
      { rotulo: "Repasse médico", href: "/repasses", acao: "ver_repasse" },
      // Atraso por idade e maiores clientes e fornecedores (issue 34), das mesmas contas.
      { rotulo: "Relatórios", href: "/relatorios", acao: "ver_contas" },
    ],
  },
];

export type ItemDeConfiguracoes = ItemDoMenu & { descricao: string };
export type SecaoDeConfiguracoes = { titulo: string; itens: ItemDeConfiguracoes[] };

/** O endereço da página que reúne as telas abaixo; no menu lateral ela fica no rodapé. */
export const HREF_DE_CONFIGURACOES = "/configuracoes";

/** As telas de Configurações (29/12/2026), que antes eram a seção Administração do menu. */
const CONFIGURACOES: readonly SecaoDeConfiguracoes[] = [
  {
    titulo: "Dados do Hub",
    itens: [
      { rotulo: "Conferência", href: "/conferencia", acao: "ver_conferencia", descricao: "Pendências para resolver e a sincronização com o ProDoctor e o Omie" },
      { rotulo: "Cadastros", href: "/cadastros", acao: "revisar_cadastros", descricao: "Profissionais, convênios e unidades que vêm do ProDoctor" },
      { rotulo: "Fornecedores", href: "/cadastros/fornecedores", acao: "revisar_cadastros", descricao: "Quem a clínica paga e de quem recebe, e o cadastro de cada um no Omie" },
      { rotulo: "Categorias", href: "/cadastros/categorias", acao: "revisar_cadastros", descricao: "Em que categoria e grupo do DRE cai cada item do plano financeiro" },
    ],
  },
  {
    titulo: "Omie",
    itens: [
      { rotulo: "Ligações e envio", href: "/cadastros/omie", acao: "revisar_cadastros", descricao: "Envio automático, departamento e conta corrente de cada unidade" },
      // As planilhas para a contabilidade montar os apps do Omie (issue 23, ADR-0006).
      { rotulo: "Preparar Omie", href: "/cadastros/preparar-omie", acao: "preparar_omie", descricao: "Planilhas para a contabilidade montar os apps do Omie" },
    ],
  },
  {
    titulo: "Acesso",
    itens: [
      // Issue 29: quem entra no Hub e com qual perfil. Só admin.
      { rotulo: "Usuários", href: "/admin/usuarios", acao: "gerenciar_usuarios", descricao: "Quem entra no Hub e com qual perfil" },
      { rotulo: "Auditoria", href: "/admin/auditoria", acao: "ver_auditoria", descricao: "Quem fez o quê, e quando" },
      { rotulo: "Minha conta", href: "/conta", acao: "acessar_painel", descricao: "Seu nome e sua senha" },
    ],
  },
];

const permitidas = <I extends ItemDoMenu, S extends { itens: I[] }>(secoes: readonly S[], perfis: readonly Perfil[]): S[] =>
  secoes.map((s) => ({ ...s, itens: s.itens.filter((i) => temPermissao(perfis, i.acao)) })).filter((s) => s.itens.length > 0);

/** As telas de Configurações que estes perfis podem abrir. */
export const configuracoesPara = (perfis: readonly Perfil[]): SecaoDeConfiguracoes[] => permitidas(CONFIGURACOES, perfis);

/** O menu de quem tem estes perfis. Esconder o item é conforto; quem decide o acesso é `exigirAcesso` na página. */
export function menuPara(perfis: readonly Perfil[]): SecaoDoMenu[] {
  return permitidas(MENU, perfis);
}

/** Um destino da busca rápida (⌘K): telas do menu e atalhos para filtros que já existem na URL. */
export type DestinoDaBusca = { rotulo: string; href: string; palavras: string[] };
export type GrupoDaBusca = { titulo: string; destinos: DestinoDaBusca[] };

/** Outras palavras para achar cada tela: o que a pessoa digita nem sempre é o nome do menu. */
const PALAVRAS: Record<string, string[]> = {
  "/dashboard": ["início", "resumo", "painel", "indicadores", "kpi", "margem", "ebitda", "resultado", "ticket", "glosa"],
  "/assistente": ["ia", "inteligência artificial", "chat", "perguntar", "o que fazer", "hoje", "ajuda"],
  "/receita": ["faturamento", "procedimentos", "glosa", "competência", "bruto", "líquido"],
  "/medicos": ["produtividade", "ranking", "profissional", "especialidade", "ticket"],
  "/convenios": ["glosa", "operadora", "plano", "faturamento", "a receber"],
  "/repasses": ["profissional", "médico", "pagamento", "lote", "demonstrativo"],
  "/contas/pagar": ["despesas", "fornecedor", "imposto", "taxa", "salário", "repasse", "insumos", "vencimento", "omie", "enviar", "aprovar", "fila"],
  "/contas/receber": ["receitas", "convênio", "paciente", "recebimento", "vencimento"],
  "/relatorios": ["atraso", "inadimplência", "aging", "maiores clientes", "maiores fornecedores", "exportar"],
  "/dre": ["demonstrativo", "resultado", "margem de contribuição", "lucro", "despesas", "custos"],
  "/conciliacao": ["extrato", "banco", "conciliar", "conta corrente", "omie", "saldo"],
  "/conferencia": ["pendências", "sincronização", "integridade", "divergência", "prodoctor"],
  "/cadastros": ["profissionais", "convênios", "unidades", "de-para", "revisão", "fornecedores"],
  "/cadastros/fornecedores": ["prestador", "cadastro", "cnpj", "cliente"],
  "/cadastros/categorias": ["plano financeiro", "item", "sem categoria", "imposto", "despesa", "dre"],
  "/cadastros/omie": ["omie", "automático", "departamento", "conta corrente", "app"],
  "/cadastros/preparar-omie": ["planilha", "contabilidade", "exportar", "fornecedores", "implantação"],
  "/conta": ["senha", "meu nome", "trocar senha"],
  "/admin/usuarios": ["usuário", "acesso", "convidar", "perfil", "senha", "desativar"],
  "/admin/auditoria": ["log", "histórico", "quem fez"],
};

/** Atalhos para filtros das telas; cada um exige a mesma permissão da tela de destino. */
const ATALHOS: readonly (DestinoDaBusca & { acao: Acao })[] = [
  { rotulo: "Pendências resolvidas", href: "/conferencia?estado=resolvida", acao: "ver_conferencia", palavras: ["histórico", "justificativa"] },
  { rotulo: "Profissionais a revisar", href: "/cadastros?tipo=profissional&filtro=a-revisar", acao: "revisar_cadastros", palavras: ["médico", "sugestão"] },
  { rotulo: "Convênios", href: "/cadastros?tipo=convenio&filtro=todos", acao: "revisar_cadastros", palavras: ["plano", "operadora"] },
  { rotulo: "Unidades", href: "/cadastros?tipo=unidade&filtro=todos", acao: "revisar_cadastros", palavras: ["local", "clínica"] },
];

/** O que a busca rápida oferece a quem tem estes perfis: as telas do menu, por seção, e os atalhos permitidos. */
export function buscaPara(perfis: readonly Perfil[]): GrupoDaBusca[] {
  const destinos = (itens: readonly ItemDoMenu[]) => itens.map((i) => ({ rotulo: i.rotulo, href: i.href, palavras: PALAVRAS[i.href] ?? [] }));
  const telas = [
    ...menuPara(perfis).map((s) => ({ titulo: s.titulo, destinos: destinos(s.itens) })),
    { titulo: "Configurações", destinos: destinos(configuracoesPara(perfis).flatMap((s) => s.itens)) },
  ].filter((g) => g.destinos.length > 0);
  const atalhos = ATALHOS.filter((a) => temPermissao(perfis, a.acao)).map(({ rotulo, href, palavras }) => ({ rotulo, href, palavras }));
  return atalhos.length > 0 ? [...telas, { titulo: "Atalhos", destinos: atalhos }] : telas;
}

/** A rota é a do item ou está abaixo dela (`/conferencias` não está abaixo de `/conferencia`). */
export function estaAtivo(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** O item ativo entre estes: o mais específico, para `/cadastros/categorias` não acender também `/cadastros`. */
export function itemAtivo(pathname: string, hrefs: readonly string[]): string | undefined {
  return hrefs.filter((h) => estaAtivo(pathname, h)).sort((a, b) => b.length - a.length)[0];
}

/** Trilha do breadcrumb: a seção e a tela. Configurações é uma página, então leva link; as seções do menu não. */
export function trilhaDe(pathname: string): PassoDaTrilha[] {
  const configuracoes = { rotulo: "Configurações", href: HREF_DE_CONFIGURACOES };
  if (pathname === HREF_DE_CONFIGURACOES) return [configuracoes];
  const telas = [
    ...MENU.flatMap((s) => s.itens.map((item) => ({ item, secao: { rotulo: s.titulo } as PassoDaTrilha }))),
    ...CONFIGURACOES.flatMap((s) => s.itens.map((item) => ({ item, secao: configuracoes as PassoDaTrilha }))),
  ];
  const ativo = itemAtivo(pathname, telas.map((x) => x.item.href));
  const tela = telas.find((x) => x.item.href === ativo);
  return tela ? [tela.secao, { rotulo: tela.item.rotulo, href: tela.item.href }] : [];
}

/** A página de Configurações ou uma das telas dela: acende o item do rodapé. */
export function ehDeConfiguracoes(pathname: string): boolean {
  return itemAtivo(pathname, [HREF_DE_CONFIGURACOES, ...CONFIGURACOES.flatMap((s) => s.itens.map((i) => i.href))]) !== undefined;
}
