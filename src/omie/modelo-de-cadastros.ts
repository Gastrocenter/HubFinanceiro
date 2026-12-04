import type { AbaDoXlsx } from "@/lib/xlsx";

/**
 * O modelo oficial de importação de Clientes e Fornecedores do Omie (versão 1.5.17), como a clínica já preenche
 * (docs/specs/planilhas-da-clinica.md, D6): aba "Omie_Clientes_Fornecedores" com o cabeçalho na linha 5 e os dados a
 * partir da linha 6, colunas B a BJ; aba "Config" com a versão e o intervalo. Nenhum CPF ou CNPJ sai do Hub: a coluna
 * fica para a contabilidade completar.
 */
export const VERSAO_DO_MODELO = "1.5.17";
export const LINHA_DO_CABECALHO = 5;
export const PRIMEIRA_LINHA = 6;

/** Os títulos da linha 5, de B a BJ, na ordem do modelo. */
export const COLUNAS_DO_MODELO = [
  "Código de Integração", "Razão Social / Nome Completo *", "CNPJ/CPF", "Nome Fantasia / Nome Abreviado", "É um Cliente?",
  "É um Fornecedor?", "É uma Transportadora?", "É um Funcionário?", "Contato", "Endereço", "Número", "Bairro", "Complemento",
  "Estado", "Cidade", "País", "CEP", "DDD Telefone", "Telefone", "DDD Telefone 2", "Telefone 2", "DDD Fax", "Fax", "Email",
  "WebSite", "Dados Bancários - Banco", "Dados Bancários - Agência", "Dados Bancários - Conta Corrente",
  "Dados Bancários - CNPJ ou CPF do Titular", "Dados Bancários - Nome do Titular da Conta",
  "Dados Bancários - Definir transferência como forma de pagamento padrão",
  "Inscrição Estadual", "Inscrição Municipal", "Inscrição SUFRAMA", "Tipo de Atividade", "CNAE Principal",
  "Optante do Simples Nacional", "Produtor Rural", "É Contribuinte?", "Tags", "Observação", "Observações Detalhadas",
  "Número de Parcelas padrão para as Vendas", "Vendedor padrão para o Cliente", "Email para a NF-e e Boleto",
  "Gerar Boleto ao Emitir a NF-e?", "CNPJ/CPF (do recebedor)", "Nome / Razão Social", "Inscrição Estadual", "Endereço",
  "Número", "Bairro", "Complemento", "Estado", "Cidade", "CEP", "Telefone", "Limite de Crédito", "Bloquear Faturamento ?",
  "Nome Fantasia / Nome Abreviado", "Chave PIX",
] as const;

const indice = (titulo: string) => COLUNAS_DO_MODELO.indexOf(titulo as (typeof COLUNAS_DO_MODELO)[number]);
const COLUNA = {
  codigo: indice("Código de Integração"),
  razao: indice("Razão Social / Nome Completo *"),
  fantasia: indice("Nome Fantasia / Nome Abreviado"),
  cliente: indice("É um Cliente?"),
  fornecedor: indice("É um Fornecedor?"),
  funcionario: indice("É um Funcionário?"),
  tags: indice("Tags"),
  observacao: indice("Observação"),
};

export type CadastroParaOmie = {
  /** "F001", "M012": estável, guardado no banco (`codigos_de_integracao`). */
  codigo: string;
  nome: string;
  /** Na ordem: unidades (Stella, Sabin), depois "Médico". */
  tags: string[];
  observacao: string;
};

/** O nome vai na razão social e no nome fantasia, como nos cadastros que a clínica já preencheu; o Omie corta em 60. */
function linhaDoCadastro(c: CadastroParaOmie): (string | null)[] {
  const valores: (string | null)[] = COLUNAS_DO_MODELO.map(() => null);
  const nome = c.nome.trim().slice(0, 60);
  valores[COLUNA.codigo] = c.codigo;
  valores[COLUNA.razao] = nome;
  valores[COLUNA.fantasia] = nome;
  valores[COLUNA.cliente] = "Não";
  valores[COLUNA.fornecedor] = "Sim";
  valores[COLUNA.funcionario] = "Não";
  valores[COLUNA.tags] = c.tags.join(",") || null;
  valores[COLUNA.observacao] = c.observacao || null;
  return valores;
}

export function abasDoModelo(cadastros: readonly CadastroParaOmie[]): AbaDoXlsx[] {
  const ordenados = [...cadastros].sort((a, b) => a.codigo.localeCompare(b.codigo));
  return [
    {
      nome: "Omie_Clientes_Fornecedores",
      linhas: [
        { linha: LINHA_DO_CABECALHO, coluna: "B", valores: [...COLUNAS_DO_MODELO] },
        ...ordenados.map((c, i) => ({ linha: PRIMEIRA_LINHA + i, coluna: "B", valores: linhaDoCadastro(c) })),
      ],
    },
    {
      nome: "Config",
      linhas: [
        { linha: 1, valores: ["Configurações"] },
        { linha: 2, valores: ["Planilha", "Omie_Clientes_Fornecedores"] },
        { linha: 3, valores: ["Versão", VERSAO_DO_MODELO] },
        { linha: 4, valores: ["Range", "B6:BJ10005"] },
      ],
    },
  ];
}

const TAG_DA_UNIDADE: Record<string, string> = { stella: "Stella", sabin: "Sabin" };

/** As tags de unidade, como a clínica usa ("Stella,Sabin"); a unidade de caixa (raiz 0) não vira tag. */
export const tagsDasUnidades = (unidades: readonly string[]) =>
  ["stella", "sabin"].filter((u) => unidades.includes(u)).map((u) => TAG_DA_UNIDADE[u]);
