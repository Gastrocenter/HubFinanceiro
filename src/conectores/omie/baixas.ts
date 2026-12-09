/**
 * A baixa de cada título no Omie, lida dos movimentos financeiros (`financas/mf`, ListarMovimentos). A listagem de
 * títulos (ListarContasPagar/Receber) não traz a data nem o valor pago (issue 28).
 *
 * A documentação não diz se o título aparece uma vez ou uma vez por baixa. As duas formas dão o mesmo resultado aqui:
 * o valor pago vem do `resumo`, que é do título inteiro, e a data é a da última baixa entre os itens do título.
 */
export type BaixaDoOmie = {
  natureza: "pagar" | "receber";
  codigoTitulo: string;
  codigoIntegracao: string | null;
  status: string | null;
  /** `resumo.cLiquidado`: o título está quitado. */
  liquidado: boolean;
  /** Valores em texto exato (ADR-0004). */
  valorPago: string;
  valorAberto: string;
  /** Data da última baixa ("AAAA-MM-DD"), ou nula se nada foi pago. */
  dataBaixa: string | null;
};

const texto = (x: unknown) => (typeof x === "string" ? x.trim() || null : typeof x === "number" ? String(x) : null);

/** Número do Omie em texto exato. Ausente ou inválido é zero. */
const valor = (x: unknown) => {
  const t = texto(x);
  return t !== null && /^-?\d+(\.\d+)?$/.test(t) ? t : "0";
};

/** "15/01/2027" → "2027-01-15". */
const dataIso = (x: unknown) => {
  const m = typeof x === "string" ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(x.trim()) : null;
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

const NATUREZA: Record<string, BaixaDoOmie["natureza"]> = { P: "pagar", R: "receber" };

export function lerBaixasDosMovimentos(movimentos: readonly unknown[]): BaixaDoOmie[] {
  const porTitulo = new Map<string, BaixaDoOmie>();
  for (const m of movimentos) {
    const item = (m ?? {}) as Record<string, unknown>;
    const d = (item.detalhes ?? {}) as Record<string, unknown>;
    const r = (item.resumo ?? {}) as Record<string, unknown>;
    // Lançamento avulso de conta corrente não é título. Sem o grupo, vale a natureza e o código.
    const grupo = texto(d.cGrupo);
    if (grupo !== null && !grupo.toUpperCase().startsWith("CONTA_A_")) continue;
    const natureza = NATUREZA[texto(d.cNatureza)?.toUpperCase() ?? ""];
    const codigoTitulo = texto(d.nCodTitulo);
    if (!natureza || !codigoTitulo || codigoTitulo === "0") continue;

    const valorPago = valor(r.nValPago);
    const data = Number(valorPago) > 0 ? (dataIso(d.dDtPagamento) ?? dataIso(d.dDtCredito)) : null;
    const chave = `${natureza}:${codigoTitulo}`;
    const anterior = porTitulo.get(chave);
    porTitulo.set(chave, {
      natureza,
      codigoTitulo,
      codigoIntegracao: texto(d.cCodIntTitulo),
      status: texto(d.cStatus),
      liquidado: texto(r.cLiquidado)?.toUpperCase() === "S",
      valorPago,
      valorAberto: valor(r.nValAberto),
      dataBaixa: [anterior?.dataBaixa ?? null, data].filter((x): x is string => x !== null).sort().at(-1) ?? null,
    });
  }
  return [...porTitulo.values()];
}
