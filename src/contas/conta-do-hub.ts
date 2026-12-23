/**
 * Conta a pagar lançada no Hub (issue 52, ADR-0008), decidido com o usuário em 22/12/2026: conta única ou parcelas, com o
 * fornecedor escolhido da lista ou digitado e o item do plano financeiro (de onde saem categoria, DRE e Omie). A regra
 * que vale é a do banco (`lancar_conta_do_hub`, `editar_conta_do_hub`, `excluir_conta_do_hub`); aqui o formulário só
 * chega lá limpo, e a tela sabe o que mostrar.
 */

/** A conta do Hub mora em `contas_pagar_receber` com empresa e codigo_local 'HUB'. */
export const CODIGO_LOCAL_DO_HUB = "HUB";

export const TIPOS_DE_FORNECEDOR = ["Fornecedor", "Prestador de Serviço"] as const;
export type TipoDeFornecedor = (typeof TIPOS_DE_FORNECEDOR)[number];

/** As raízes do plano que aceitam lançamento, e o nome da unidade de cada uma (`unidade_do_plano`). */
export const UNIDADES_DO_PLANO = [
  { raiz: "1", nome: "Stella Central" },
  { raiz: "2", nome: "Sabin" },
  { raiz: "3", nome: "TNI" },
] as const;

export const MAXIMO_DE_PARCELAS = 24;

/** O que o formulário manda ao banco, já conferido no formato. */
export type ContaDoHub = {
  fornecedor: string;
  tipo: TipoDeFornecedor;
  descricao: string;
  documento: string;
  /** Código do item do plano, "1.02.001.0008". */
  item: string;
  /** Texto exato, com ponto: "1234.56" (ADR-0004). */
  valor: string;
  vencimento: string;
  competencia: string;
};

export type ContaNova = ContaDoHub & { parcelas: string };

export const ehContaDoHub = (codigoLocal: string | null | undefined) => codigoLocal === CODIGO_LOCAL_DO_HUB;

/** O número que a tela mostra: "HUB-12" na conta do Hub, para não confundir com o do ProDoctor. */
export const numeroNaTela = (codigoLocal: string | null | undefined, numero: string) =>
  ehContaDoHub(codigoLocal) ? `HUB-${numero}` : numero;

/**
 * O valor como a pessoa digita ("1.234,56", "1234,5", "1234.56") em texto exato com ponto, ou null se não é um valor de
 * dinheiro. Com vírgula, os pontos são de milhar; sem vírgula, o ponto é o decimal.
 */
export function valorDigitado(texto: string): string | null {
  const t = texto.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  let normal: string;
  if (t.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(t)) return null;
    normal = t.replace(/\./g, "").replace(",", ".");
  } else {
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    normal = t;
  }
  const [inteiro, decimal] = normal.split(".");
  const limpo = inteiro.replace(/^0+(?=\d)/, "");
  if (limpo.length > 12) return null;
  const resultado = decimal === undefined ? limpo : `${limpo}.${decimal}`;
  return /^0+(\.0+)?$/.test(resultado) ? null : resultado;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ITEM = /^[123]\.02\.\d+\.\d+$/;

/** Os campos de texto do formulário, conferidos. O erro é a frase que a pessoa lê. */
export function lerContaDoHub(campo: (nome: string) => string): { ok: true; conta: ContaDoHub } | { ok: false; erro: string } {
  const fornecedor = campo("fornecedor").trim().replace(/\s+/g, " ");
  const tipo = campo("tipo");
  const descricao = campo("descricao").trim();
  const documento = campo("documento").trim();
  const item = campo("item");
  const valor = valorDigitado(campo("valor"));
  const vencimento = campo("vencimento");
  const competencia = campo("competencia");

  if (!fornecedor) return { ok: false, erro: "Escreva o fornecedor." };
  if (fornecedor.length > 120) return { ok: false, erro: "O fornecedor passa de 120 letras." };
  if (!TIPOS_DE_FORNECEDOR.includes(tipo as TipoDeFornecedor)) return { ok: false, erro: "Escolha o tipo de fornecedor." };
  if (!descricao) return { ok: false, erro: "Escreva a descrição." };
  if (descricao.length > 200) return { ok: false, erro: "A descrição passa de 200 letras." };
  if (documento.length > 60) return { ok: false, erro: "O número do documento passa de 60 letras." };
  if (!ITEM.test(item)) return { ok: false, erro: "Escolha o item do plano." };
  if (!valor) return { ok: false, erro: "Valor inválido. Use, por exemplo, 1.234,56." };
  if (!DATA.test(vencimento)) return { ok: false, erro: "Escolha o vencimento." };
  if (!DATA.test(competencia)) return { ok: false, erro: "Escolha a competência." };
  return { ok: true, conta: { fornecedor, tipo: tipo as TipoDeFornecedor, descricao, documento, item, valor, vencimento, competencia } };
}

/** A conta nova, com o número de parcelas (1 a 24). */
export function lerContaNova(campo: (nome: string) => string): { ok: true; conta: ContaNova } | { ok: false; erro: string } {
  const lida = lerContaDoHub(campo);
  if (!lida.ok) return lida;
  const parcelas = campo("parcelas").trim() || "1";
  if (!/^\d{1,2}$/.test(parcelas) || Number(parcelas) < 1 || Number(parcelas) > MAXIMO_DE_PARCELAS) {
    return { ok: false, erro: `Parcelas: de 1 a ${MAXIMO_DE_PARCELAS}.` };
  }
  return { ok: true, conta: { ...lida.conta, parcelas: String(Number(parcelas)) } };
}

/**
 * O que a pessoa pode fazer com a conta do Hub, pela mesma regra do banco (`conta_do_hub_para_mudar`): só quem lançou,
 * enquanto ela não está aprovada nem no Omie; excluir, só se ela nunca passou pelo envio.
 */
export function mudancasDaContaDoHub(c: {
  lancadaPorMim: boolean;
  aprovacao: "esperando" | "aprovada" | "devolvida" | null;
  envio: "pendente" | "enviado" | "cancelado" | null;
}): { editar: boolean; excluir: boolean } {
  const editar = c.lancadaPorMim && c.aprovacao !== "aprovada" && c.envio !== "enviado";
  return { editar, excluir: editar && c.envio === null };
}
