import type { ClienteOmie } from "./cliente";

/**
 * O extrato de uma conta corrente no Omie (`financas/extrato`, ListarExtrato), para a conciliação bancária no Hub
 * (issue 56, ADR-0009). Escrito pela documentação do Omie, ainda sem um extrato real:
 * - a resposta traz uma conta só, com os saldos no cabeçalho e os movimentos em `listaMovimentos`;
 * - cada movimento tem `nCodLancamento`, a data, o valor, o cliente ou fornecedor e a data da conciliação no Omie.
 *
 * A confirmar com a integração bancária ligada (issue 56):
 * - se as linhas importadas do banco e ainda sem lançamento aparecem aqui;
 * - o sinal do valor: o Hub usa o sinal que vier e, se vier sempre positivo, a natureza "P" (pagamento) vira saída;
 * - se `nCodLancamento` é o mesmo código que `ConciliarLancCC` recebe.
 * Por isso o leitor não é chamado por nenhuma rota ou agendamento ainda.
 */
export type MovimentoDoExtrato = {
  /** `nCodLancamento`. Chave do movimento dentro da conta. */
  codigoOmie: string;
  /** "AAAA-MM-DD". */
  data: string;
  /** Texto exato, com sinal: entrada positiva, saída negativa (ADR-0004). */
  valor: string;
  /** O que identifica o movimento para a pessoa: o cliente ou fornecedor, ou a observação. */
  historico: string;
  documento: string | null;
  natureza: string | null;
  categoria: string | null;
  origem: string | null;
  situacao: string | null;
  /** `dDataConciliacao`: já conciliado no próprio Omie. */
  conciliadoNoOmieEm: string | null;
  dados: unknown;
};

export type ExtratoDaConta = {
  saldoAnterior: string | null;
  saldoAtual: string | null;
  saldoConciliado: string | null;
  movimentos: MovimentoDoExtrato[];
};

const texto = (x: unknown) => (typeof x === "string" ? x.trim() || null : typeof x === "number" ? String(x) : null);

/** Número do Omie em texto exato; ausente ou inválido é nulo. Aceita "1.234,56" por segurança. */
function valorExato(x: unknown): string | null {
  const t = texto(x);
  if (t === null) return null;
  const normal = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t;
  return /^-?\d+(\.\d+)?$/.test(normal) ? normal : null;
}

/** "15/01/2027" → "2027-01-15"; "2027-01-15" passa como está. */
function dataIso(x: unknown): string | null {
  const t = texto(x);
  if (t === null) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}

/** "2027-01-15" → "15/01/2027", o formato do pedido. */
const dataDoOmie = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function pedidoDoExtrato(codigoContaCorrente: string, de: string, ate: string): Record<string, unknown> {
  return { nCodCC: Number(codigoContaCorrente), dPeriodoInicial: dataDoOmie(de), dPeriodoFinal: dataDoOmie(ate), cExibirApenasSaldo: "N" };
}

export function lerExtrato(resposta: unknown): ExtratoDaConta {
  const r = (resposta ?? {}) as Record<string, unknown>;
  const lista = Array.isArray(r.listaMovimentos) ? r.listaMovimentos : [];
  const movimentos: MovimentoDoExtrato[] = [];
  for (const item of lista) {
    const m = (item ?? {}) as Record<string, unknown>;
    const codigoOmie = texto(m.nCodLancamento);
    const data = dataIso(m.dDataLancamento);
    const bruto = valorExato(m.nValorDocumento);
    // Linha de saldo ou sem identificação não é movimento.
    if (!codigoOmie || codigoOmie === "0" || !data || bruto === null) continue;
    const natureza = texto(m.cNatureza)?.toUpperCase() ?? null;
    const valor = !bruto.startsWith("-") && natureza === "P" ? `-${bruto}` : bruto;
    movimentos.push({
      codigoOmie,
      data,
      valor,
      historico: texto(m.cRazCliente) ?? texto(m.cDesCliente) ?? texto(m.cObservacoes) ?? texto(m.cDesCategoria) ?? "Sem histórico",
      documento: texto(m.cNumero),
      natureza,
      categoria: texto(m.cDesCategoria),
      origem: texto(m.cOrigem),
      situacao: texto(m.cSituacao),
      conciliadoNoOmieEm: dataIso(m.dDataConciliacao),
      dados: item,
    });
  }
  return {
    saldoAnterior: valorExato(r.nSaldoAnterior),
    saldoAtual: valorExato(r.nSaldoAtual),
    saldoConciliado: valorExato(r.nSaldoConciliado),
    movimentos,
  };
}

/** Onde a leitura vai. Em produção, o Postgres; nos testes, memória. */
export type RepositorioDoExtrato = {
  /** Guarda a resposta como veio, antes de normalizar (ADR-0002). Devolve o id da leitura. */
  salvarLeitura: (leitura: {
    app: string;
    contaCorrente: string;
    de: string;
    ate: string;
    pedido: Record<string, unknown>;
    bruto: unknown;
  }) => Promise<string>;
  /** Idempotente por (app, conta corrente, código do Omie): ler de novo atualiza, nunca duplica. */
  gravarMovimentos: (leituraId: string, app: string, contaCorrente: string, extrato: ExtratoDaConta) => Promise<void>;
};

/** Lê o extrato de uma conta num período e grava: o bruto primeiro, depois os movimentos normalizados. */
export async function lerExtratoDaConta({
  cliente,
  repositorio,
  app,
  contaCorrente,
  de,
  ate,
}: {
  cliente: ClienteOmie;
  repositorio: RepositorioDoExtrato;
  app: string;
  contaCorrente: string;
  de: string;
  ate: string;
}): Promise<{ leituraId: string; movimentos: number }> {
  const pedido = pedidoDoExtrato(contaCorrente, de, ate);
  const bruto = await cliente.chamar("financas/extrato", "ListarExtrato", pedido);
  const leituraId = await repositorio.salvarLeitura({ app, contaCorrente, de, ate, pedido, bruto });
  const extrato = lerExtrato(bruto);
  await repositorio.gravarMovimentos(leituraId, app, contaCorrente, extrato);
  return { leituraId, movimentos: extrato.movimentos.length };
}
