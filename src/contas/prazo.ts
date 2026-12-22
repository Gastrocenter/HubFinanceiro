/**
 * O prazo de uma conta em aberto, em texto curto abaixo da data de vencimento (22/12/2026). A data absoluta continua à
 * vista, porque o financeiro concilia pela data; o texto só diz a urgência. Conta paga (ou sem vencimento) não tem prazo,
 * e vencimento a mais de 7 dias também não: a tela só chama atenção para o que está perto.
 */
export type PrazoDaConta = { texto: string; tom: "erro" | "atencao" };

const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

export function prazoDoVencimento(vencimento: string, hoje: string, paga: boolean): PrazoDaConta | null {
  if (paga || !vencimento) return null;
  const dias = diasEntre(hoje, vencimento);
  if (dias < -1) return { texto: `venceu há ${-dias} dias`, tom: "erro" };
  if (dias === -1) return { texto: "venceu ontem", tom: "erro" };
  if (dias === 0) return { texto: "vence hoje", tom: "atencao" };
  if (dias === 1) return { texto: "vence amanhã", tom: "atencao" };
  if (dias <= 7) return { texto: `vence em ${dias} dias`, tom: "atencao" };
  return null;
}
