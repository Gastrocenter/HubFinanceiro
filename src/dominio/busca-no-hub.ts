/**
 * Busca do Hub (22/12/2026): além das telas, a barra do topo acha os dados — profissionais, convênios, fornecedores e
 * clientes das contas e as próprias contas. O banco devolve o que achou (`buscar_no_hub`); aqui vira grupos com link.
 */

import { temPermissao, type Perfil } from "./permissoes";
import { formatarData } from "./formatar-data";
import { formatarReais } from "./formatar-reais";

export const MINIMO_DA_BUSCA = 2;
export const MAXIMO_DA_BUSCA = 80;

/** O texto que vale buscar: sem espaços nas pontas, entre 2 e 80 letras; senão `null`. */
export function textoDaBusca(texto: unknown): string | null {
  if (typeof texto !== "string") return null;
  const t = texto.trim().replace(/\s+/g, " ");
  return t.length >= MINIMO_DA_BUSCA && t.length <= MAXIMO_DA_BUSCA ? t : null;
}

/** Os grupos que o perfil pode ver: cada um exige a permissão da tela para onde o link leva. */
export function gruposPermitidos(perfis: readonly Perfil[]) {
  return {
    profissionais: temPermissao(perfis, "ver_receita"),
    convenios: temPermissao(perfis, "ver_receita"),
    contas: temPermissao(perfis, "ver_contas"),
  };
}

type Natureza = "pagar" | "receber";
type Profissional = { id: string; nome: string; medico: boolean | null };
type Convenio = { id: string; nome: string };
type Pessoa = { nome: string; natureza: Natureza; contas: number; mes: string | null };
type Conta = {
  id: string;
  natureza: Natureza;
  codigo_local: string | null;
  numero: string | null;
  fornecedor: string | null;
  historico: string | null;
  documento: string | null;
  vencimento: string | null;
  mes: string | null;
  valor: number | string | null;
};
export type ResultadoDoBanco = { profissionais?: Profissional[]; convenios?: Convenio[]; pessoas?: Pessoa[]; contas?: Conta[] };

export type AchadoDaBusca = { chave: string; rotulo: string; detalhe: string; href: string };
export type GrupoDeAchados = { titulo: string; achados: AchadoDaBusca[] };

/**
 * O link das contas abre na aba Todas e no mês da conta, filtrado pelo fornecedor ou cliente: assim a conta achada está
 * na tabela, seja qual for a aba ou o mês de onde a pessoa veio.
 */
export function linkDasContas(natureza: Natureza, pessoa: string | null, mes: string | null): string {
  const busca = new URLSearchParams();
  if (mes) busca.set("mes", mes.slice(0, 7));
  busca.set("aba", "todas");
  if (pessoa) busca.set("fornecedor", pessoa);
  return `/contas/${natureza}?${busca.toString()}`;
}

const NATUREZA: Record<Natureza, string> = { pagar: "A pagar", receber: "A receber" };

function numeroDaConta(c: Conta): string {
  if (!c.numero) return "";
  return c.codigo_local === "HUB" ? `HUB-${c.numero}` : `nº ${c.numero}`;
}

/** Os grupos que a busca mostra, na ordem: profissionais, convênios, fornecedores e clientes, contas. Grupo vazio some. */
export function gruposDaBusca(r: ResultadoDoBanco): GrupoDeAchados[] {
  const grupos: GrupoDeAchados[] = [
    {
      titulo: "Profissionais",
      achados: (r.profissionais ?? []).map((p) => ({
        chave: `profissional-${p.id}`,
        rotulo: p.nome,
        detalhe: p.medico === false ? "Profissional" : "Médico",
        href: `/medicos/${p.id}`,
      })),
    },
    {
      titulo: "Convênios",
      achados: (r.convenios ?? []).map((c) => ({ chave: `convenio-${c.id}`, rotulo: c.nome, detalhe: "Convênio", href: `/convenios/${c.id}` })),
    },
    {
      titulo: "Fornecedores e clientes",
      achados: (r.pessoas ?? []).map((p) => ({
        chave: `pessoa-${p.natureza}-${p.nome}`,
        rotulo: p.nome,
        detalhe: `${NATUREZA[p.natureza]} · ${p.contas} ${p.contas === 1 ? "conta" : "contas"}`,
        href: linkDasContas(p.natureza, p.nome, p.mes),
      })),
    },
    {
      titulo: "Contas",
      achados: (r.contas ?? []).map((c) => ({
        chave: `conta-${c.id}`,
        rotulo: [c.fornecedor, numeroDaConta(c)].filter(Boolean).join(" · ") || "Conta",
        detalhe: [
          NATUREZA[c.natureza],
          c.vencimento ? `vence ${formatarData(c.vencimento)}` : null,
          c.valor !== null ? formatarReais(String(c.valor)) : null,
          c.historico,
        ]
          .filter(Boolean)
          .join(" · "),
        href: linkDasContas(c.natureza, c.fornecedor, c.mes ?? c.vencimento),
      })),
    },
  ];
  return grupos.filter((g) => g.achados.length > 0);
}
