import { comFiltros, lerFiltros } from "@/contas/filtros";
import type { Resultado } from "@/contas/resultado";
import { mesDe, somarMeses, type Aba } from "@/dominio/selecao";
import { compararValores, somarValores, type ValorExato } from "@/dominio/valor";
import { COLUNAS, type Cartao, type ContaEmAberto, type Quadro, type TipoDeAcao } from "./acoes";

/**
 * Peças do painel no formato do dashboard do finora: saudação, receitas e despesas do mês, próximos vencimentos e a
 * caixa "Atenção". Tudo sai das mesmas leituras do resultado e do quadro de ações; nada muda no ProDoctor.
 */

/** "Bom dia" até 11h, "Boa tarde" até 17h, "Boa noite" no resto (hora de São Paulo, 0–23). */
export function saudacao(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/** Receitas e despesas do mês: o já efetivado mais o que ainda vence nele. O vencido em aberto fica de fora (é risco). */
export function totaisDoMes(r: Pick<Resultado, "recebido" | "aReceber" | "pago" | "aPagar">): { receitas: ValorExato; despesas: ValorExato } {
  return { receitas: somarValores([r.recebido, r.aReceber]), despesas: somarValores([r.pago, r.aPagar]) };
}

export type ProximoVencimento = ContaEmAberto & { venceHoje: boolean; href: string };

/**
 * As contas em aberto que vencem de hoje em diante, da mais próxima à mais distante (no mesmo dia, a maior primeiro).
 * O link abre a tela de contas no mês do vencimento, naquele dia, só em aberto e do mesmo fornecedor.
 */
export function proximosVencimentos(contas: readonly ContaEmAberto[], hoje: string, aba: Aba, quantos = 6): ProximoVencimento[] {
  const base = { ...lerFiltros({}, hoje), aba };
  return contas
    .filter((c) => c.vencimento >= hoje)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || compararValores(b.valor, a.valor) || a.id - b.id)
    .slice(0, quantos)
    .map((c) => {
      const mes = mesDe(c.vencimento);
      return {
        ...c,
        venceHoje: c.vencimento === hoje,
        href: comFiltros(
          `/contas/${c.natureza}`,
          base,
          { mes, comparar: somarMeses(mes, -1), de: c.vencimento, ate: c.vencimento, situacoes: ["aberta"], fornecedor: c.fornecedor },
          hoje,
        ),
      };
    });
}

/** Cor do botão na caixa "Atenção", como no finora: a pagar em rosa, a receber em claro, o resto em escuro. */
export type TomDeAtencao = "rosa" | "claro" | "escuro";

const TOM: Record<TipoDeAcao, TomDeAtencao> = {
  contas_pagar: "rosa",
  contas_receber: "claro",
  repasse: "escuro",
  pendencias: "escuro",
  sem_categoria: "escuro",
  sincronizacoes: "escuro",
};

export type ItemDeAtencao = Cartao & { tom: TomDeAtencao };

/** O que pede ação no quadro (vencido, vence hoje, esta semana), nessa ordem. O "em dia" não entra. */
export function atencaoDoDia(quadro: Quadro): ItemDeAtencao[] {
  return COLUNAS.filter((c) => c !== "em_dia").flatMap((coluna) => quadro[coluna].map((c) => ({ ...c, tom: TOM[c.tipo] })));
}
