/** O que espera alguém em cada tela, para o número ao lado do nome no menu (29/12/2026). Null = não deu para contar. */
export type NumerosDoMenu = {
  pagarVencidas: number | null;
  receberVencidas: number | null;
  aConciliar: number | null;
  pendencias: number | null;
};
export type AvisoDoMenu = { texto: string; descricao: string };

const LIMITE = 999;

const TELAS: readonly { href: string; numero: keyof NumerosDoMenu; um: string; varios: string }[] = [
  { href: "/contas/pagar", numero: "pagarVencidas", um: "conta vencida", varios: "contas vencidas" },
  { href: "/contas/receber", numero: "receberVencidas", um: "conta vencida", varios: "contas vencidas" },
  { href: "/conciliacao", numero: "aConciliar", um: "movimento a conciliar", varios: "movimentos a conciliar" },
  { href: "/conferencia", numero: "pendencias", um: "pendência aberta", varios: "pendências abertas" },
  // A Conferência mora em Configurações: o número também aparece no item do menu, para não ficar escondido.
  { href: "/configuracoes", numero: "pendencias", um: "pendência aberta na Conferência", varios: "pendências abertas na Conferência" },
];

/** O aviso de cada tela, pelo endereço dela. Zero ou contagem que falhou não viram aviso: o menu fica sem o número. */
export function avisosDoMenu(n: NumerosDoMenu): Record<string, AvisoDoMenu> {
  return Object.fromEntries(
    TELAS.flatMap(({ href, numero, um, varios }) => {
      const v = n[numero];
      if (!v) return [];
      return [[href, { texto: v > LIMITE ? `${LIMITE}+` : String(v), descricao: `${v} ${v === 1 ? um : varios}` }]];
    }),
  );
}
