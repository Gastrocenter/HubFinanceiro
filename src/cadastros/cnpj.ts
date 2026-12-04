/**
 * CNPJ do médico PJ (issue 25), numérico ou alfanumérico (IN RFB 2.229/2024): 12 caracteres [0-9A-Z] e 2 dígitos
 * verificadores, módulo 11, em que cada caractere vale o código ASCII menos 48.
 *
 * ATENÇÃO: espelho de `cnpj_valido` no banco (migration `*_omie_de_para.sql`), que repete a checagem ao gravar.
 * Mudou aqui, muda lá; os mesmos casos estão em `supabase/tests/omie_de_para.sql`.
 */

const PESOS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Como o usuário digita ("12.abc.345/01de-35") para os 14 caracteres que o banco guarda ("12ABC34501DE35"). */
export function normalizarCnpj(texto: string): string {
  return texto.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function digito(base: string, pesos: readonly number[]): number {
  const soma = [...base].reduce((t, ch, i) => t + (ch.charCodeAt(0) - 48) * pesos[i], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Já normalizado: 14 caracteres, maiúsculos, sem pontuação. */
export function cnpjValido(cnpj: string): boolean {
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const dv1 = digito(cnpj.slice(0, 12), PESOS_1);
  const dv2 = digito(cnpj.slice(0, 13), PESOS_2);
  return Number(cnpj[12]) === dv1 && Number(cnpj[13]) === dv2;
}

/** "12ABC34501DE35" → "12.ABC.345/01DE-35". */
export function formatarCnpj(cnpj: string): string {
  return /^[0-9A-Z]{14}$/.test(cnpj) ? `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}` : cnpj;
}

/** A razão social vai ao cadastro de fornecedor do Omie, que aceita até 60 caracteres. */
export const LIMITE_DA_RAZAO_SOCIAL = 60;

export type PjValidado = { ok: true; cnpj: string | null; razaoSocial: string | null } | { ok: false; erro: string };

/**
 * O PJ como chega do formulário. Os dois vazios apagam o PJ; um sem o outro, CNPJ inválido ou razão social longa
 * voltam com a mensagem para a tela, antes de chegar ao banco.
 */
export function validarPj(entrada: { cnpj: unknown; razaoSocial: unknown }): PjValidado {
  const cnpj = normalizarCnpj(typeof entrada.cnpj === "string" ? entrada.cnpj : "");
  const razaoSocial = (typeof entrada.razaoSocial === "string" ? entrada.razaoSocial : "").replace(/\s+/g, " ").trim();
  if (cnpj === "" && razaoSocial === "") return { ok: true, cnpj: null, razaoSocial: null };
  if (cnpj === "") return { ok: false, erro: "Escreva o CNPJ." };
  if (razaoSocial === "") return { ok: false, erro: "Escreva a razão social." };
  if (!cnpjValido(cnpj)) return { ok: false, erro: "CNPJ inválido: confira os dígitos." };
  if (razaoSocial.length > LIMITE_DA_RAZAO_SOCIAL)
    return { ok: false, erro: `A razão social pode ter até ${LIMITE_DA_RAZAO_SOCIAL} caracteres (limite do Omie).` };
  return { ok: true, cnpj, razaoSocial };
}
