/**
 * O nome que a Conferência mostra no lugar do código da empresa: o ProDoctor usa `STELLA_CENTRAL`, os apps do Omie
 * usam `stella` e `sabin`. Código que ainda não tem nome aparece como veio, para nunca esconder uma empresa nova.
 */
const NOMES: Record<string, string> = {
  STELLA_CENTRAL: "Stella Central",
  SABIN: "Sabin",
  stella: "Stella Central",
  sabin: "Sabin",
};

export const nomeDaEmpresa = (codigo: string): string => NOMES[codigo] ?? codigo;
