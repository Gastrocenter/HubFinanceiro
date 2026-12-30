/**
 * Para onde vai o dinheiro de uma conta a pagar pela Omie.CASH (issue 57): o Pix ou a conta bancária do cadastro do
 * fornecedor no Omie. O banco só entrega o que foi aprovado (`favorecido_do_titulo`); aqui vira o grupo
 * `cnab_integracao_bancaria` do título. Quem paga é o administrador, no Omie, com o token.
 */
export type Favorecido =
  | { forma: "pix"; chave: string }
  | { forma: "conta"; banco: string; agencia: string; conta: string; documento: string; nome: string };

const CAMPOS = { pix: ["chave"], conta: ["banco", "agencia", "conta", "documento", "nome"] } as const;

/** Confere o que o banco devolveu: faltando um campo, o título não sai com pagamento pela metade. */
export function lerFavorecido(dado: unknown): Favorecido | null {
  if (dado === null) return null;
  const f = dado as Record<string, unknown>;
  const campos = f.forma === "pix" || f.forma === "conta" ? CAMPOS[f.forma] : null;
  if (!campos?.every((c) => typeof f[c] === "string" && f[c] !== "")) throw new Error("Os dados de pagamento do fornecedor vieram incompletos.");
  return f as Favorecido;
}

/** As finalidades da API de contas a pagar do Omie, na forma "TRA" (transferência). */
const FINALIDADE = { conta: "01", pix: "01.3" } as const;

const CPF_OU_CNPJ_COM_MASCARA = /^(\d{3}\.\d{3}\.\d{3}-\d{2}|[0-9A-Z]{2}\.[0-9A-Z]{3}\.[0-9A-Z]{3}\/[0-9A-Z]{4}-\d{2})$/i;
const TELEFONE_COM_DDD = /^\(\d{2}\)\s?\d{4,5}-?\d{4}$/;

/** A Omie.CASH quer CPF e CNPJ sem pontuação e telefone com +55. Só mexe no que tem máscara clara; o resto vai como está. */
export function chavePixParaOmie(chave: string): string {
  const c = chave.trim();
  if (CPF_OU_CNPJ_COM_MASCARA.test(c)) return c.replaceAll(/[^0-9A-Z]/gi, "");
  if (TELEFONE_COM_DDD.test(c)) return `+55${c.replaceAll(/\D/g, "")}`;
  return c;
}

export function pagamentoDoTitulo(f: Favorecido): Record<string, unknown> {
  return f.forma === "pix"
    ? { codigo_forma_pagamento: "TRA", finalidade_transferencia: FINALIDADE.pix, pix_qrcode: chavePixParaOmie(f.chave) }
    : {
        codigo_forma_pagamento: "TRA",
        finalidade_transferencia: FINALIDADE.conta,
        banco_transferencia: f.banco,
        agencia_transferencia: f.agencia,
        conta_corrente_transferencia: f.conta,
        cpf_cnpj_transferencia: f.documento,
        nome_transferencia: f.nome.slice(0, 60),
      };
}

/** O pedido como fica guardado no Hub: a forma de pagamento sim, o Pix e a conta não (eles ficam no cadastro do Omie). */
export function semDadosBancarios(payload: Record<string, unknown> | null): Record<string, unknown> | null {
  const grupo = payload?.cnab_integracao_bancaria as Record<string, unknown> | undefined;
  if (!payload || !grupo) return payload;
  const { codigo_forma_pagamento, finalidade_transferencia } = grupo;
  return { ...payload, cnab_integracao_bancaria: { codigo_forma_pagamento, finalidade_transferencia } };
}
