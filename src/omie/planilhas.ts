import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import type { ValorExato } from "@/dominio/valor";

/**
 * As planilhas da seção "Preparar Omie" (issue 23, ADR-0006). Cada uma é a proposta do Hub para a contabilidade montar o
 * plano e os cadastros dos apps do Omie. Os totais vêm somados do banco (ADR-0004); aqui só se formata. Nenhuma tem dado
 * de paciente (ADR-0005).
 */
export type Planilha = {
  colunas: string[];
  linhas: string[][];
  /** O que a tela deve avisar antes do download (ex.: contas ainda sem categoria). */
  aviso?: string;
};

export type TipoDePlanilha = "categorias" | "unidades" | "clientes" | "fornecedores" | "medicos";

/** O que a tela mostra de cada planilha: onde ela entra no Omie e o cuidado ao usar (pesquisa de 01/12/2026). */
export const PLANILHAS_DO_OMIE: readonly { tipo: TipoDePlanilha; titulo: string; ondeEntra: string; cuidado?: string }[] = [
  {
    tipo: "categorias",
    titulo: "Categorias",
    ondeEntra: "Proposta para o plano de categorias, que entra pela Planilha de Configuração do Painel do Contador.",
    cuidado: "Só entra antes do primeiro lançamento com categoria. Depois, o Omie não exclui nem reordena, só desativa.",
  },
  {
    tipo: "unidades",
    titulo: "Unidades",
    ondeEntra: "Um app do Omie por unidade, com o departamento de mesmo nome, cadastrado à mão em cada app.",
  },
  {
    tipo: "clientes",
    titulo: "Clientes (convênios)",
    ondeEntra: "Copiar para o modelo oficial de importação de Clientes e Fornecedores do Omie.",
    cuidado: "No modelo do Omie, coluna vazia apaga o dado de um cadastro que já existe.",
  },
  {
    tipo: "fornecedores",
    titulo: "Fornecedores",
    ondeEntra:
      "Já no modelo oficial de importação do Omie (xlsx), com o código de integração F### da clínica, as tags de unidade e a categoria na observação. O CNPJ fica para completar.",
    cuidado: "No modelo do Omie, coluna vazia apaga o dado de um cadastro que já existe.",
  },
  {
    tipo: "medicos",
    titulo: "Médicos do repasse",
    ondeEntra:
      "Fornecedores PJ do repasse, já no modelo oficial do Omie (xlsx), com o código M### da clínica e a tag Médico. CNPJ e razão social do PJ ficam para a contabilidade.",
    cuidado: "Preencha CNPJ e razão social antes de copiar: no modelo do Omie, coluna vazia apaga o dado de um cadastro que já existe.",
  },
];

/** Reais com vírgula e sem separador de milhar, como o Omie e o Excel em português leem num campo de valor. */
export function centavosParaPlanilha(centavos: bigint | string): string {
  const total = BigInt(centavos);
  const absoluto = total < 0n ? -total : total;
  return `${total < 0n ? "-" : ""}${absoluto / 100n},${(absoluto % 100n).toString().padStart(2, "0")}`;
}

/**
 * O valor exato arredondado uma vez para centavos (meio para cima) e escrito como `centavosParaPlanilha`. Cada linha da
 * planilha já é um total somado no banco, então este é o arredondamento do total, não de parcela (ADR-0004).
 */
export const valorParaPlanilha = (valor: ValorExato) => centavosParaPlanilha(arredondarParaCentavos(valor));

/** Texto que o Excel tomaria por fórmula ganha um apóstrofo; número negativo ("-12,30") continua número. */
function semFormula(celula: string): string {
  if (/^[=+@\t\r]/.test(celula) || (celula.startsWith("-") && !/^-\d+(,\d+)?$/.test(celula))) return `'${celula}`;
  return celula;
}

function celulaCsv(celula: string): string {
  const segura = semFormula(celula);
  return /[;"\r\n]/.test(segura) ? `"${segura.replace(/"/g, '""')}"` : segura;
}

/** CSV que o Excel em português abre direto: BOM de UTF-8, ponto e vírgula e quebra CRLF. */
export function montarCsv({ colunas, linhas }: Planilha): string {
  return `﻿${[colunas, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n")}\r\n`;
}

const TIPO_NO_OMIE = { pagar: "Despesa", receber: "Receita" } as const;

/** Linha de `planilha_omie_categorias`. */
export type LinhaDeCategoria = {
  natureza: "pagar" | "receber";
  categoria: string;
  itens: string;
  contas: number;
  pago: ValorExato;
  recebido: ValorExato;
};

/** Como `planilha_omie_categorias` chama a linha das contas cujo item ainda não tem categoria. */
const SEM_CATEGORIA = "Sem categoria";

export function planilhaDeCategorias(linhas: LinhaDeCategoria[]): Planilha {
  return {
    colunas: ["Categoria", "Tipo no Omie", "Itens do plano do ProDoctor", "Contas no período", "Pago no período", "Recebido no período", "Observação"],
    aviso: linhas.some((l) => l.categoria === SEM_CATEGORIA)
      ? "Há contas sem categoria. Classifique os itens em Categorias antes de a contabilidade fechar o plano do Omie."
      : undefined,
    linhas: linhas.map((l) => [
      l.categoria,
      TIPO_NO_OMIE[l.natureza],
      l.itens,
      String(l.contas),
      valorParaPlanilha(l.pago),
      valorParaPlanilha(l.recebido),
      l.categoria === SEM_CATEGORIA ? "Itens ainda sem categoria no Hub: classificar antes de montar o plano." : "",
    ]),
  };
}

/** Como `unidade_do_plano` chama cada unidade, e o nome que a contabilidade reconhece. */
const nomeDaUnidade = (u: string) => (u === "stella" || u === "sabin" ? ROTULO_DA_ABA[u] : "Sem unidade (caixa)");

/** Linha de `planilha_omie_cadastros`: o realizado no período e, à parte, o que está em aberto (de qualquer data). */
export type LinhaDeCadastro = {
  tipo: string;
  nome: string;
  unidades: string[];
  contas_no_periodo: number;
  pago_no_periodo: ValorExato;
  recebido_no_periodo: ValorExato;
  contas_em_aberto: number;
  valor_em_aberto: ValorExato;
};

/** No Omie, cliente e fornecedor são o mesmo cadastro; a divisão aqui é só para a contabilidade conferir em partes. */
const TIPOS: Record<"clientes" | "fornecedores", readonly string[]> = {
  clientes: ["Convênio"],
  fornecedores: ["Fornecedor", "Prestador de Serviço"],
};

/** As linhas de um lado do cadastro: a planilha e a aba Fornecedores de Cadastros (issue 39) usam o mesmo filtro. */
export const linhasDoCadastro = (linhas: readonly LinhaDeCadastro[], quais: "clientes" | "fornecedores") =>
  linhas.filter((l) => TIPOS[quais].includes(l.tipo));

export function planilhaDeCadastros(linhas: LinhaDeCadastro[], quais: "clientes" | "fornecedores"): Planilha {
  return {
    // "Nome/Razão Social" é a coluna obrigatória do modelo de importação do Omie.
    // As outras colunas são para a contabilidade conferir; não existem no modelo do Omie.
    colunas: ["Nome/Razão Social", "Tipo no ProDoctor", "Unidades (apps do Omie)", "Contas no período", "Pago no período", "Recebido no período", "Contas em aberto", "Valor em aberto"],
    linhas: linhasDoCadastro(linhas, quais).map((l) => [
        l.nome,
        l.tipo,
        l.unidades.map(nomeDaUnidade).sort().join(", "),
        String(l.contas_no_periodo),
        valorParaPlanilha(l.pago_no_periodo),
        valorParaPlanilha(l.recebido_no_periodo),
        String(l.contas_em_aberto),
        valorParaPlanilha(l.valor_em_aberto),
      ]),
  };
}

/** Linha de `planilha_omie_medicos`. */
export type LinhaDeMedico = { nome: string; eh_medico: boolean | null; titulos: number; total_centavos: string; ultimo_mes: string };

export function planilhaDeMedicos(linhas: LinhaDeMedico[]): Planilha {
  return {
    // CNPJ e razão social do PJ ainda não existem no Hub (issue 25): ficam em branco para a contabilidade preencher.
    colunas: ["Nome no ProDoctor", "CNPJ do PJ", "Razão social do PJ", "Lotes de repasse (títulos)", "Repasse no período", "Último mês", "Observação"],
    linhas: linhas.map((l) => [
      l.nome,
      "",
      "",
      String(l.titulos),
      centavosParaPlanilha(l.total_centavos),
      rotuloDoMes(l.ultimo_mes),
      l.eh_medico === true ? "" : "Ainda não revisado como médico em Cadastros.",
    ]),
  };
}

/** As unidades e o que vai para cada app do Omie (ADR-0006). Não vem do banco: é a regra de `unidade_do_plano`. */
export function planilhaDeUnidades(): Planilha {
  return {
    colunas: ["Unidade", "App do Omie", "Departamento", "Contas do Hub que vão para ele"],
    linhas: [
      ["Stella Central", "App da Stella Central", "Stella Central", "Raízes 1 e 3 do plano (a 3 é a TNI) e convênios da Stella"],
      ["Albert Sabin", "App da Albert Sabin", "Albert Sabin", "Raiz 2 do plano e convênios da Sabin"],
    ],
  };
}
