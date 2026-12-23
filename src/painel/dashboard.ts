import type { CategoriaRealizada } from "@/contas/cascata";
import { somarValores, compararValores, type ValorExato } from "@/dominio/valor";
import { somarMeses, type Mes } from "@/dominio/selecao";

/**
 * Peças do Dashboard que não são de tela: a saudação, a janela do gráfico, as despesas com "outras" e a produção por
 * profissional. Nenhuma cria número novo: só escolhem, ordenam e somam linhas que já vêm exatas do banco
 * (somarValores, exceção em CODING_STANDARDS).
 */

/** "Bom dia" até 11h, "Boa tarde" até 17h, "Boa noite" no resto (hora de São Paulo, 0–23). */
export function saudacao(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Os meses do gráfico de entradas e saídas: `quantos` meses terminando no mês escolhido. Um mês futuro (o controle
 * oferece até dois à frente) ainda não tem caixa: a janela para no mês corrente.
 */
export function janelaDoGrafico(escolhido: Mes, corrente: Mes, quantos: number): Mes[] {
  const fim = escolhido < corrente ? escolhido : corrente;
  return Array.from({ length: quantos }, (_, i) => somarMeses(fim, i - quantos + 1));
}

export type OutrasDespesas = { categorias: number; contas: number; total: ValorExato };

/**
 * As maiores categorias de despesa e o resto somado em "Outras". As categorias já vêm ordenadas (`despesasDoMes`);
 * maiores + outras = todas, então a soma bate com o pago do resultado.
 */
export function despesasComOutras(
  todas: readonly CategoriaRealizada[],
  limite: number,
): { maiores: CategoriaRealizada[]; outras: OutrasDespesas | null } {
  const maiores = todas.slice(0, limite);
  const resto = todas.slice(limite);
  if (resto.length === 0) return { maiores, outras: null };
  return {
    maiores,
    outras: {
      categorias: resto.length,
      contas: resto.reduce((n, c) => n + c.contas, 0),
      total: somarValores(resto.map((c) => c.total)),
    },
  };
}

/** Uma linha "profissional" do `resumo_receita`. `id` nulo = profissional ainda sem de-para. */
export type LinhaDeProfissional = {
  id: number | null;
  nome: string;
  linhas: number;
  bruto: string | null;
  glosa: string | null;
  liquido: string | null;
};

export type ProducaoPorProfissional = {
  maiores: LinhaDeProfissional[];
  /** Os demais somados: profissionais, procedimentos e valores. `null` quando todos cabem. */
  outros: { profissionais: number; procedimentos: number; bruto: ValorExato; glosa: ValorExato; liquido: ValorExato } | null;
};

/**
 * Os profissionais que mais produziram no mês, pelo bruto (a mesma ordem da tela de receita), e o resto somado. As
 * linhas particionam o total do banco: maiores + outros = linha "total".
 */
export function producaoPorProfissional(linhas: readonly LinhaDeProfissional[], limite: number): ProducaoPorProfissional {
  const ordenadas = [...linhas].sort(
    (a, b) => compararValores(b.bruto ?? "0", a.bruto ?? "0") || a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const maiores = ordenadas.slice(0, limite);
  const resto = ordenadas.slice(limite);
  if (resto.length === 0) return { maiores, outros: null };
  const soma = (campo: "bruto" | "glosa" | "liquido") => somarValores(resto.map((l) => l[campo] ?? "0"));
  return {
    maiores,
    outros: {
      profissionais: resto.length,
      procedimentos: resto.reduce((n, l) => n + l.linhas, 0),
      bruto: soma("bruto"),
      glosa: soma("glosa"),
      liquido: soma("liquido"),
    },
  };
}
