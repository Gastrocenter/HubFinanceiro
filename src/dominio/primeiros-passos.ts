import { temPermissao, type Acao, type Perfil } from "./permissoes";

/** `numero` segue a ordem de leitura, contando só os passos que a pessoa vê. */
export type Passo = { numero: number; titulo: string; descricao: string; href: string; rotuloDoLink: string };
export type MomentoDoGuia = { titulo: string; passos: Passo[] };

type PassoComAcao = Omit<Passo, "numero"> & { acao: Acao };

/**
 * O guia "Primeiros passos": o que cada pessoa faz no Hub, em ordem de rotina. Cada passo exige a mesma permissão da
 * tela de destino, então ninguém lê um passo que leva a uma tela que não abre (o servidor continua decidindo o acesso).
 */
const GUIA: readonly { titulo: string; passos: readonly PassoComAcao[] }[] = [
  {
    titulo: "Todo dia",
    passos: [
      {
        acao: "acessar_painel",
        titulo: "Veja como está o mês",
        descricao:
          "O Dashboard mostra o resultado do mês, os indicadores e o que precisa de atenção hoje. Use o seletor de mês no topo para voltar no tempo e as abas Stella Central, Sabin e Todas para trocar de unidade.",
        href: "/dashboard",
        rotuloDoLink: "Abrir o Dashboard",
      },
      {
        acao: "ver_contas",
        titulo: "Confira o que vence",
        descricao:
          "Contas a pagar e Contas a receber mostram cada conta pelo vencimento: vencida, a vencer ou já paga. Comece pelas vencidas.",
        href: "/contas/pagar",
        rotuloDoLink: "Abrir Contas a pagar",
      },
      {
        acao: "ver_conferencia",
        titulo: "Veja se os dados estão em dia",
        descricao:
          "A Conferência avisa quando alguma busca de dados parou ou quando um número do Hub não bate com o ProDoctor. Se houver aviso vermelho, os números das outras telas podem estar incompletos.",
        href: "/conferencia",
        rotuloDoLink: "Abrir a Conferência",
      },
    ],
  },
  {
    titulo: "Toda semana",
    passos: [
      {
        acao: "ver_contas",
        titulo: "Acompanhe as contas",
        descricao:
          "Nas contas a pagar e a receber você filtra por período, unidade, categoria e nome, e baixa a tabela em planilha com o botão Exportar.",
        href: "/contas/receber",
        rotuloDoLink: "Abrir Contas a receber",
      },
      {
        acao: "ver_receita",
        titulo: "Veja o que a clínica produziu",
        descricao:
          "Receita mostra os procedimentos do mês, o valor produzido e a glosa (o que o convênio não pagou). Médicos e Convênios mostram a mesma produção por profissional e por operadora.",
        href: "/receita",
        rotuloDoLink: "Abrir a Receita",
      },
      {
        acao: "ver_repasse",
        titulo: "Acompanhe o repasse dos médicos",
        descricao:
          "Repasses lista os lotes que o ProDoctor fechou, por profissional, e o que ainda falta repassar. O demonstrativo de cada médico pode ser baixado em CSV.",
        href: "/repasses",
        rotuloDoLink: "Abrir os Repasses",
      },
      {
        acao: "ver_contas",
        titulo: "Veja o resultado e o atraso",
        descricao:
          "O DRE gerencial mostra o resultado de cada mês por grupo de receita e despesa. Relatórios mostra as contas em atraso por idade e os maiores clientes e fornecedores.",
        href: "/dre",
        rotuloDoLink: "Abrir o DRE gerencial",
      },
    ],
  },
  {
    titulo: "Quando o Hub pedir",
    passos: [
      {
        acao: "revisar_cadastros",
        titulo: "Revise os cadastros novos",
        descricao:
          "Quando o ProDoctor traz um profissional, convênio ou fornecedor novo, ele fica “a revisar” até alguém confirmar. Aqui você marca quem é médico e a unidade de cada convênio. Criar e editar cadastros continua no ProDoctor.",
        href: "/cadastros",
        rotuloDoLink: "Abrir os Cadastros",
      },
      {
        acao: "revisar_cadastros",
        titulo: "Classifique os itens sem categoria",
        descricao:
          "Cada item do plano financeiro do ProDoctor precisa de uma categoria do Hub e de um grupo do DRE. Item sem categoria aparece como “Sem categoria” nas contas e numa linha à parte no DRE.",
        href: "/cadastros/categorias",
        rotuloDoLink: "Abrir as Categorias",
      },
      {
        acao: "resolver_pendencia",
        titulo: "Resolva as pendências",
        descricao:
          "Na Conferência, a lista de Pendências mostra o que o Hub não conseguiu conciliar. Algumas fecham sozinhas quando você corrige o cadastro indicado; outras você resolve à mão, com uma justificativa.",
        href: "/conferencia",
        rotuloDoLink: "Ver as pendências",
      },
      {
        acao: "enviar_omie",
        titulo: "Envie as contas ao Omie",
        descricao:
          "Em Contas a pagar e a receber, a coluna Omie mostra o estado de cada conta: esperando aprovação, aprovada ou pronta, bloqueada (com o que falta), com erro ou já no Omie. A conta a pagar em aberto só vai depois que alguém aprova, na linha ou marcando várias. Envie pelo botão da linha ou use “Enviar todas as prontas” no topo da tabela. Nada vai sozinho: o envio sempre pede confirmação.",
        href: "/contas/pagar",
        rotuloDoLink: "Abrir Contas a pagar",
      },
    ],
  },
  {
    titulo: "Só para a administração",
    passos: [
      {
        acao: "gerenciar_usuarios",
        titulo: "Dê acesso a quem precisa",
        descricao:
          "Em Usuários você convida pessoas por e-mail, escolhe o perfil de cada uma e desativa o acesso de quem saiu. Quem entra sem perfil só vê a tela “sem acesso”.",
        href: "/admin/usuarios",
        rotuloDoLink: "Abrir os Usuários",
      },
      {
        acao: "preparar_omie",
        titulo: "Prepare o Omie com a contabilidade",
        descricao:
          "Preparar Omie reúne as planilhas que a contabilidade usa para montar o plano de categorias, os clientes e os fornecedores do Omie antes do primeiro lançamento.",
        href: "/cadastros/preparar-omie",
        rotuloDoLink: "Abrir Preparar Omie",
      },
      {
        acao: "ver_auditoria",
        titulo: "Consulte quem fez o quê",
        descricao: "A Auditoria registra os acessos e as mudanças feitas no Hub. Nada ali pode ser editado nem apagado.",
        href: "/admin/auditoria",
        rotuloDoLink: "Abrir a Auditoria",
      },
    ],
  },
];

/** Palavras que aparecem nas telas e não são óbvias para quem não é do financeiro. */
export const PALAVRAS_DO_HUB: readonly { termo: string; significado: string }[] = [
  { termo: "ProDoctor", significado: "O sistema da clínica, onde atendimentos, convênios e contas são lançados. O Hub só lê dele." },
  { termo: "Omie", significado: "O sistema financeiro e contábil. O Hub envia a ele as contas que você marca e recebe de volta as baixas." },
  { termo: "Competência", significado: "O mês em que o atendimento aconteceu, não o mês em que o dinheiro entrou." },
  { termo: "Glosa", significado: "Valor que o convênio se recusou a pagar de um procedimento. Pode ser recuperado depois." },
  { termo: "Repasse", significado: "O valor que a clínica paga ao médico pelos procedimentos dele." },
  { termo: "Pendência", significado: "Algo que o Hub não conseguiu conciliar sozinho e que alguém precisa olhar." },
  { termo: "Sincronização", significado: "A busca diária de dados no ProDoctor e no Omie. Se parar, os números ficam desatualizados." },
  { termo: "Parcial", significado: "Mês ainda em andamento: o número vai mudar até o fim do mês." },
];

/** O guia de quem tem estes perfis: só os passos que as permissões dele abrem, sem momento vazio. */
export function guiaPara(perfis: readonly Perfil[]): MomentoDoGuia[] {
  let numero = 0;
  return GUIA.map((m) => ({
    titulo: m.titulo,
    passos: m.passos
      .filter((p) => temPermissao(perfis, p.acao))
      .map((p) => ({ numero: ++numero, titulo: p.titulo, descricao: p.descricao, href: p.href, rotuloDoLink: p.rotuloDoLink })),
  })).filter((m) => m.passos.length > 0);
}
