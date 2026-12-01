import type { Aba } from "@/dominio/selecao";

/** Unidade de um convênio (issue 13). `null` = sem unidade: só aparece na aba Todas, e vira pendência. */
export type UnidadeDoConvenio = Exclude<Aba, "todas"> | null;

const SABIN_SINAI = /sabin\s*sinai/iu;
/** "Sabin" como palavra inteira ("Sabinópolis" não conta). */
const SABIN = /(?<!\p{L})sabin(?!\p{L})/iu;

/**
 * A unidade pelo nome do convênio: o ProDoctor cria um convênio por unidade, com o sufixo da Sabin no nome
 * ("Unidade Sabin", "0Unidade Sabin", "U Sabin", "Unidade Albert Sabin"). "Sabin Sinai" fica em branco até o
 * financeiro decidir (28/11/2026). O resto é Stella Central.
 *
 * Decide os convênios novos na sincronização. A migration 20261201022412_unidade_do_convenio.sql aplicou a mesma
 * regra, em regex do Postgres, uma vez só, nos convênios que já existiam: é um retrato daquele dia, não um espelho vivo.
 */
export function unidadeDoConvenio(nome: string): UnidadeDoConvenio {
  if (SABIN_SINAI.test(nome)) return null;
  return SABIN.test(nome) ? "sabin" : "stella";
}

/** A unidade que a tela de Cadastros aceita: Stella Central, Albert Sabin ou "" (sem unidade). */
export function lerUnidadePedida(valor: FormDataEntryValue | null): UnidadeDoConvenio | undefined {
  if (valor === "stella" || valor === "sabin") return valor;
  if (valor === "") return null;
  return undefined;
}
