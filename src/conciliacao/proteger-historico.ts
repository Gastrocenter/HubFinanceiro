/**
 * O histórico do banco sem dado de paciente (ADR-0005). Um Pix recebido traz o nome e às vezes o CPF de quem pagou, e
 * quem paga à clínica costuma ser paciente. Regra pura, aplicada antes de gravar:
 * - CPF, e-mail e telefone saem sempre;
 * - na entrada e na devolução, só ficam as palavras do banco e das operadoras; o resto é tratado como nome e sai, a não
 *   ser que o texto traga CNPJ ou o tipo da empresa (LTDA, EIRELI);
 * - na saída o nome fica: é o fornecedor ou o médico, e é ele que ajuda a achar a conta.
 */
const PALAVRAS_QUE_FICAM = new Set(
  `PIX TED DOC TEF LIQ LIQUIDACAO BOLETO BLOQUETO COBRANCA TITULO TITULOS DEB AUT AUTOM AUTOMATICO AUTOMATICA CRED CR DB DEBITO CREDITO TAR
  TARIFA TARIFAS PACOTE SERVICOS TRANSF TRANSFERENCIA TRANSFERIDO PAGTO PAGAMENTO PAGAMENTOS PAG REC RECEB RECEBIMENTO RECEBIDO RECEBIDA
  RECEBIDOS ENVIADO ENVIADA COMPRA COMPRAS VENDA VENDAS CARTAO CARTOES ANTECIPACAO DEVOLUCAO DEVOLVIDO DEVOLVIDA DEV ESTORNO ESTORNADO
  RENDIMENTO RENDIMENTOS REND APLICACAO APLIC APLICACOES RESGATE RESG INVEST INVESTIMENTO CDB CDI POUPANCA JUROS MULTA IOF IR IRRF DEPOSITO DEP
  DINHEIRO CHEQUE COMPENSADO CONVENIO CONVENIOS ORDEM BANCARIA BANCARIO REMESSA RETORNO LOTE MESMA TITULARIDADE ENTRE CONTAS CONTA CORRENTE CC
  AGENCIA AG QR CODE QRCODE CHAVE DINAMICO ESTATICO INTERNET MOBILE CELULAR CAIXA ELETRONICO SAQUE FOLHA SALARIO
  VISA MASTER MASTERCARD ELO AMEX HIPERCARD MAESTRO ELECTRON CIELO STONE REDE GETNET PAGSEGURO PAGBANK SUMUP SAFRAPAY SIPAG VERO
  BANCO BCO BRASIL BRADESCO ITAU SANTANDER UNICRED SICOOB SICREDI INTER NUBANK SAFRA
  UNIMED CASSI POSTAL SAUDE AMIL CEDPLAN FUNDAFFEMG AMAGIS PETROBRAS CEMIG ABERTTA SABIN SINAI CASEMBRAPA COOPSS FUSEX MEDISERVICE PLASC
  SULAMERICA TELOS STELLA GASTROCENTER
  SEM HISTORICO S/A LTDA EIRELI EPP DE DO DA DOS DAS E EM NO NA POR VIA A O`.split(/\s+/),
);
const LIGACAO = new Set("DE DO DA DOS DAS E EM NO NA POR VIA A O".split(" "));

const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const CPF_MASCARADO = /[*•xX]{2,3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?[*•xX\d]{2}/g;
const EMAIL = /\S+@\S+/g;
const TELEFONE = /\+\d{10,14}(?!\d)|\(\d{2}\)\s?\d{4,5}-?\d{4}/g;
const CNPJ = /(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)/;

const comparavel = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

export function protegerHistorico(historico: string, entrada: boolean): string {
  const limpo = historico.replace(CPF_MASCARADO, " ").replace(CPF, " ").replace(EMAIL, " ").replace(TELEFONE, " ").replace(/\s+/g, " ").trim();
  const texto = comparavel(limpo);
  const devolucao = /\b(DEV|DEVOL\w*|ESTORN\w*|REEMBOLS\w*)\b/.test(texto);
  if (!entrada && !devolucao) return limpo || "Sem histórico";
  if (CNPJ.test(texto) || /\b(LTDA|EIRELI)\b/.test(texto)) return limpo;

  const palavras = limpo.split(/[\s|:;,_]+|(?<=\D)[-.](?=\D|$)|^[-.]/).filter((p) => /[\p{L}\p{N}]/u.test(p));
  // Número curto ou data ajuda a achar a linha no banco; número longo pode ser documento ou telefone.
  const fica = (p: string) => PALAVRAS_QUE_FICAM.has(comparavel(p)) || (/^[\d/.-]+$/.test(p) && p.replace(/\D/g, "").length <= 8);
  const ficaram = palavras.filter(fica);
  const saiuNome = ficaram.length < palavras.length;
  if (!saiuNome) return limpo || "Sem histórico";
  // "PIX RECEBIDO DE" sem o nome: a ligação do fim perde o sentido.
  while (ficaram.length > 0 && LIGACAO.has(comparavel(ficaram[ficaram.length - 1]))) ficaram.pop();
  return `${ficaram.join(" ") || (entrada ? "Entrada" : "Saída")} (nome omitido)`;
}

/** O número do documento do banco; com 11 dígitos ou mais pode ser CPF, e não fica. */
export function protegerDocumento(documento: string | null): string | null {
  const t = documento?.trim();
  if (!t || /[@*]/.test(t)) return null;
  const digitos = t.replace(/\D/g, "");
  return digitos.length > 0 && digitos.length < 11 && !/\p{L}{3,}/u.test(t) && !/^0+$/.test(digitos) ? t : null;
}
