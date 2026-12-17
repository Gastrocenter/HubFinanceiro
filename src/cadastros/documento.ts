/**
 * O documento de quem recebe o repasse: CNPJ (issue 25) ou CPF (issue 47).
 *
 * CNPJ numérico ou alfanumérico (IN RFB 2.229/2024): 12 caracteres [0-9A-Z] e 2 dígitos
 * verificadores, módulo 11, em que cada caractere vale o código ASCII menos 48.
 *
 * ATENÇÃO: espelho de `cnpj_valido` (migration `*_omie_de_para.sql`) e de `cpf_valido` (`*_repasse_aceita_cpf.sql`) no
 * banco, que repete a checagem ao gravar.
 * Mudou aqui, muda lá; os mesmos casos estão em `supabase/tests/omie_de_para.sql`.
 */

const PESOS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Como o usuário digita ("12.abc.345/01de-35") para os 14 caracteres que o banco guarda ("12ABC34501DE35"). */
export function normalizarDocumento(texto: string): string {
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

/** Já normalizado: 11 dígitos, sem pontuação. */
export function cpfValido(cpf: string): boolean {
  if (!/^[0-9]{11}$/.test(cpf) || /^(.)\1{10}$/.test(cpf)) return false;
  return [9, 10].every((n) => {
    const soma = [...cpf.slice(0, n)].reduce((t, ch, i) => t + Number(ch) * (n + 1 - i), 0);
    return ((soma * 10) % 11) % 10 === Number(cpf[n]);
  });
}

/** "12ABC34501DE35" → "12.ABC.345/01DE-35"; "52998224725" → "529.982.247-25". Outro formato volta como está. */
export function formatarDocumento(d: string): string {
  if (/^[0-9A-Z]{14}$/.test(d)) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (/^[0-9]{11}$/.test(d)) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  return d;
}

/**
 * O documento de quem recebe, para mostrar fora do cadastro (extrato do médico, issue 49): CNPJ inteiro, CPF mascarado
 * como `cpf_mascarado` no banco ("52998224725" → "***.982.247-**").
 */
export function documentoParaMostrar(d: string): string {
  if (/^[0-9]{11}$/.test(d)) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  return formatarDocumento(d);
}

/** A razão social (ou o nome completo) vai ao cadastro de fornecedor do Omie, que aceita até 60 caracteres. */
export const LIMITE_DA_RAZAO_SOCIAL = 60;

export type RecebedorValidado = { ok: true; documento: string | null; nome: string | null } | { ok: false; erro: string };

/**
 * Quem recebe o repasse, como chega do formulário: CNPJ com a razão social, ou CPF com o nome completo. Os dois vazios
 * apagam; um sem o outro, dígito errado ou nome longo voltam com a mensagem para a tela, antes de chegar ao banco.
 */
export function validarRecebedor(entrada: { documento: unknown; nome: unknown }): RecebedorValidado {
  const documento = normalizarDocumento(typeof entrada.documento === "string" ? entrada.documento : "");
  const nome = (typeof entrada.nome === "string" ? entrada.nome : "").replace(/\s+/g, " ").trim();
  if (documento === "" && nome === "") return { ok: true, documento: null, nome: null };
  if (documento === "") return { ok: false, erro: "Escreva o CNPJ ou o CPF." };
  if (nome === "") return { ok: false, erro: "Escreva a razão social ou o nome completo." };
  if (documento.length !== 11 && documento.length !== 14) return { ok: false, erro: "O CNPJ tem 14 caracteres e o CPF, 11." };
  if (documento.length === 11 && !cpfValido(documento)) return { ok: false, erro: "CPF inválido: confira os dígitos." };
  if (documento.length === 14 && !cnpjValido(documento)) return { ok: false, erro: "CNPJ inválido: confira os dígitos." };
  if (nome.length > LIMITE_DA_RAZAO_SOCIAL)
    return { ok: false, erro: `O nome pode ter até ${LIMITE_DA_RAZAO_SOCIAL} caracteres (limite do Omie).` };
  return { ok: true, documento, nome };
}
