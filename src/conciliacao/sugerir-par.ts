import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";

/**
 * A sugestão de par da conciliação bancária (issue 56, ADR-0009): para cada linha do extrato ainda pendente, a conta do
 * Hub que provavelmente é a mesma movimentação. Regra pura, sem banco: a tela mostra a sugestão e a pessoa confirma.
 *
 * Uma conta só vira sugestão com o **mesmo valor em centavos e o mesmo sentido** (entrada com conta a receber, saída
 * com conta a pagar) e data até `janelaDeDias` de distância. Entre as que passam, ganha a de nome mais parecido com o
 * histórico do banco e, no empate, a de data mais próxima. Cada conta serve a uma linha só.
 *
 * Confiança "alta" é a que "Aceitar sugestões" concilia de uma vez:
 * - o nome do cliente ou fornecedor aparece no histórico do banco; ou
 * - é a única conta com esse valor na janela, a até 2 dias.
 * O resto é "média": aparece como sugestão, mas só concilia com o clique da pessoa.
 */

/** Uma linha do extrato. `valor` com sinal: entrada positiva, saída negativa. `data` em "AAAA-MM-DD". */
export type LinhaDoExtrato = { id: string; data: string; valor: ValorExato; historico: string };

/** Uma conta do Hub. `valor` com sinal: a receber positiva, a pagar negativa. `data`: baixa ou, em aberto, vencimento. */
export type ContaCandidata = { id: string; data: string; valor: ValorExato; nome: string; descricao: string };

export type Confianca = "alta" | "media";
export type Sugestao = { linhaId: string; contaId: string; confianca: Confianca; diasDeDiferenca: number; nomeBate: boolean };

/** Palavras do histórico do banco que dizem o meio, não quem pagou ou recebeu. */
const PALAVRAS_DO_BANCO = new Set([
  "PIX", "TED", "DOC", "TEF", "LIQ", "BOLETO", "DEB", "AUT", "AUTOM", "CRED", "DEBITO", "CREDITO", "TAR", "TARIFA",
  "TRANSF", "TRANSFERENCIA", "PAGTO", "PAGAMENTO", "PAG", "REC", "RECEB", "RECEBIMENTO", "ENVIADO", "RECEBIDO", "COMPRA",
  "CARTAO", "LTDA", "EIRELI", "SA", "ME", "EPP", "CIA", "DOS", "DAS", "DE", "DA", "DO", "E", "EM", "PARA", "COM",
]);

/** As palavras que identificam alguém: sem acento, em maiúsculas, sem as do banco, com 3 letras ou mais. */
export function palavrasDoNome(texto: string): Set<string> {
  const limpo = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ");
  return new Set(limpo.split(" ").filter((p) => p.length >= 3 && !PALAVRAS_DO_BANCO.has(p) && !/^\d+$/.test(p)));
}

/** Dias entre duas datas "AAAA-MM-DD", sem fuso. */
export function diasEntre(a: string, b: string): number {
  return Math.abs(Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))) / 86_400_000;
}

type Par = { linha: LinhaDoExtrato; conta: ContaCandidata; dias: number; comuns: number; unica: boolean };

export function sugerirPares(
  linhas: readonly LinhaDoExtrato[],
  contas: readonly ContaCandidata[],
  { janelaDeDias = 5 }: { janelaDeDias?: number } = {},
): Map<string, Sugestao> {
  const porCentavos = new Map<bigint, ContaCandidata[]>();
  for (const c of contas) {
    const k = arredondarParaCentavos(c.valor);
    if (k === 0n) continue;
    porCentavos.set(k, [...(porCentavos.get(k) ?? []), c]);
  }
  const nomes = new Map(contas.map((c) => [c.id, palavrasDoNome(`${c.nome} ${c.descricao}`)]));

  const pares: Par[] = [];
  for (const linha of linhas) {
    const k = arredondarParaCentavos(linha.valor);
    if (k === 0n) continue;
    const doHistorico = palavrasDoNome(linha.historico);
    const naJanela = (porCentavos.get(k) ?? []).filter((c) => diasEntre(c.data, linha.data) <= janelaDeDias);
    for (const conta of naJanela) {
      const comuns = [...(nomes.get(conta.id) ?? [])].filter((p) => doHistorico.has(p)).length;
      pares.push({ linha, conta, dias: diasEntre(conta.data, linha.data), comuns, unica: naJanela.length === 1 });
    }
  }

  // O melhor par primeiro: mais palavras em comum, depois menos dias. Empate final pelos ids, para dar sempre o mesmo.
  pares.sort(
    (a, b) =>
      b.comuns - a.comuns || a.dias - b.dias || a.linha.id.localeCompare(b.linha.id) || a.conta.id.localeCompare(b.conta.id),
  );

  const sugestoes = new Map<string, Sugestao>();
  const contasUsadas = new Set<string>();
  for (const p of pares) {
    if (sugestoes.has(p.linha.id) || contasUsadas.has(p.conta.id)) continue;
    const nomeBate = p.comuns > 0;
    sugestoes.set(p.linha.id, {
      linhaId: p.linha.id,
      contaId: p.conta.id,
      confianca: nomeBate || (p.unica && p.dias <= 2) ? "alta" : "media",
      diasDeDiferenca: p.dias,
      nomeBate,
    });
    contasUsadas.add(p.conta.id);
  }
  return sugestoes;
}

/**
 * As contas que a pessoa pode escolher em "Buscar outra": o mesmo valor em centavos e o mesmo sentido, como o banco
 * exige ao conciliar, a qualquer distância de data dentro do que foi carregado. As mais próximas da data primeiro.
 */
export function contasDoMesmoValor<C extends ContaCandidata>(linha: LinhaDoExtrato, contas: readonly C[]): C[] {
  const k = arredondarParaCentavos(linha.valor);
  return contas
    .filter((c) => arredondarParaCentavos(c.valor) === k)
    .sort((a, b) => diasEntre(a.data, linha.data) - diasEntre(b.data, linha.data) || a.id.localeCompare(b.id));
}
