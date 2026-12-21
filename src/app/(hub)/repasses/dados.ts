import "server-only";
import { cache } from "react";
import type { Aba, Mes } from "@/dominio/selecao";
import { chaveDoProfissional } from "@/medicos/ranking";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerTudo } from "@/lib/ler-tudo";
import { saldosDoMes, type SaldoDoProfissional, type TituloDoHistorico } from "@/repasses/saldo";
import {
  aRepassarEDescontar,
  comSituacao,
  situacaoDoProfissional,
  type ContasDoLote,
  type RepasseDoProfissionalNoMes,
  type TituloComSituacao,
} from "@/repasses/situacao";
import type { LinhaDoDemonstrativo } from "@/repasses/extrato";
import type { RepasseNoOmie } from "@/omie/aprovacao";
import { lerBaixas } from "@/omie/repositorio-do-envio";

/** Linha de `resumo_repasses`. */
export type LinhaDoResumoDeRepasses = {
  agrupamento: "total" | "unidade" | "profissional" | "titulo";
  numero_repasse: string | null;
  data_repasse: string | null;
  profissional_id: number | null;
  nome: string;
  eh_medico: boolean | null;
  titulos: number;
  linhas: number;
  total_exato: string;
  total_centavos: string;
};

/** O resumo de repasses de um mês na aba: a mesma leitura da tela de repasses, dividida entre as telas. */
export const lerResumoDeRepasses = cache(async (mes: string, aba: Aba): Promise<LinhaDoResumoDeRepasses[]> => {
  const { data, error } = await criarClienteAdmin().rpc("resumo_repasses", { p_mes: mes, p_aba: aba });
  if (error) throw new Error(`repasses de ${mes}: ${error.message}`);
  return (data ?? []) as LinhaDoResumoDeRepasses[];
});

/** As contas a pagar ligadas a estes lotes pelo `num_repasse` (issue 37). */
export async function lerContasDosLotes(lotes: string[]): Promise<ContasDoLote[]> {
  if (lotes.length === 0) return [];
  const { data, error } = await criarClienteAdmin().rpc("contas_dos_lotes", { p_lotes: lotes });
  if (error) throw new Error(`contas dos lotes de repasse: ${error.message}`);
  return (data ?? []) as ContasDoLote[];
}

/** Os títulos do mês com a situação (pago, a pagar, sem conta) pela conta a pagar do lote. */
export const lerTitulosComSituacao = cache(async (mes: string, aba: Aba): Promise<TituloComSituacao[]> => {
  const titulos = (await lerResumoDeRepasses(mes, aba)).filter((l) => l.agrupamento === "titulo");
  const lotes = [...new Set(titulos.flatMap((t) => (t.numero_repasse ? [t.numero_repasse.trim()] : [])))];
  return comSituacao(titulos, await lerContasDosLotes(lotes));
});

/** O demonstrativo de um profissional (pelo cadastro, ou pelo nome de origem sem de-para) no mês. */
export async function lerDemonstrativo(mes: string, aba: Aba, profissionalId: number | null, nome: string | null) {
  const db = criarClienteAdmin();
  return lerTudo<LinhaDoDemonstrativo>(
    (de, ate) =>
      db
        .rpc("demonstrativo_de_repasse", { p_mes: mes, p_aba: aba, p_profissional_id: profissionalId, p_nome_origem: nome })
        .range(de, ate),
    `demonstrativo de ${mes}`,
  );
}

/**
 * O débito entre meses de cada profissional (issue 44), contado desde o primeiro mês de repasse que o Hub tem. Cada
 * unidade tem o seu débito (17/12/2026), e o saldo do profissional é a soma das unidades. As partes vêm de
 * `partes_de_repasse`, as mesmas que formam o título do Omie.
 */
export const lerSaldosDoMes = cache(async (mes: Mes): Promise<Map<string, SaldoDoProfissional>> => {
  const db = criarClienteAdmin();
  type Linha = { titulo_id: number; mes: Mes; profissional_id: number | null; nome: string; unidade: string | null; centavos: string };
  // O `select` do rpc pede os centavos como texto (nunca Number em dinheiro); o cliente não sabe tipar isso numa função
  // que devolve tabela, daí o tipo da página escrito à mão.
  type Pagina = PromiseLike<{ data: Linha[] | null; error: { message: string } | null }>;
  const linhas = await lerTudo<Linha>(
    (de, ate) =>
      db
        .rpc("partes_de_repasse")
        .select("titulo_id, mes, profissional_id, nome, unidade, centavos:centavos::text")
        .lte("mes", mes)
        .order("titulo_id")
        .order("unidade", { nullsFirst: false })
        .range(de, ate) as unknown as Pagina,
    `partes de repasse até ${mes}`,
  );
  const titulos: TituloDoHistorico[] = linhas.map((l) => ({
    mes: l.mes,
    profissional_id: l.profissional_id,
    nome: l.nome,
    unidade: l.unidade,
    total_centavos: l.centavos,
  }));
  return saldosDoMes(titulos, mes);
});

export type LinhaDoRepasse = RepasseDoProfissionalNoMes & { chave: string; profissional_id: number | null; eh_medico: boolean | null };

/**
 * A tabela por profissional, a mesma na tela e no "Exportar". Em Todas, traz o saldo entre meses e inclui quem só tem
 * débito anterior, sem título no mês.
 */
export async function lerRepassePorProfissional(mes: Mes, aba: Aba): Promise<LinhaDoRepasse[]> {
  const [resumo, titulos, saldos] = await Promise.all([
    lerResumoDeRepasses(mes, aba),
    lerTitulosComSituacao(mes, aba),
    aba === "todas" ? lerSaldosDoMes(mes) : null,
  ]);
  const doMes = resumo
    .filter((l) => l.agrupamento === "profissional")
    .map((l): LinhaDoRepasse => {
      const chave = chaveDoProfissional(l.profissional_id, l.nome);
      const dele = titulos.filter((t) => chaveDoProfissional(t.profissional_id, t.nome) === chave);
      return {
        chave,
        profissional_id: l.profissional_id,
        nome: l.nome,
        eh_medico: l.eh_medico,
        titulos: l.titulos,
        linhas: l.linhas,
        ...aRepassarEDescontar(dele),
        saldo: saldos?.get(chave) ?? null,
        situacao: situacaoDoProfissional(dele),
      };
    });
  const jaNaTabela = new Set(doMes.map((l) => l.chave));
  const soDebito = [...(saldos ?? [])]
    .filter(([chave]) => !jaNaTabela.has(chave))
    .map(([chave, saldo]): LinhaDoRepasse => ({
      chave,
      profissional_id: chave.startsWith("id:") ? Number(chave.slice(3)) : null,
      nome: saldo.nome,
      eh_medico: null,
      titulos: 0,
      linhas: 0,
      aRepassar: 0n,
      desconto: 0n,
      saldo,
      situacao: null,
    }));
  return [...doMes, ...soDebito];
}

/** Linha de `a_repassar`: o que o profissional produziu e ainda não entrou em nenhum lote de repasse no ProDoctor. */
export type ARepassar = {
  profissional_id: number | null;
  nome: string;
  eh_medico: boolean | null;
  procedimentos: number;
  bruto: string;
  mes_mais_antigo: string;
};

/** Uma linha por profissional (poucas dezenas), então cabe numa consulta. */
export const lerARepassar = cache(async (aba: Aba): Promise<ARepassar[]> => {
  const { data, error } = await criarClienteAdmin().rpc("a_repassar", { p_aba: aba });
  if (error) throw new Error(error.message);
  return (data ?? []) as ARepassar[];
});

/** Quem recebe o repasse de um profissional: CNPJ e razão social, ou CPF e nome completo (issues 46 e 47). */
export type Recebedor = { id: number; nome: string; documento: string | null; razao_social: string | null; colegas: number };

/**
 * O cadastro de quem recebe e quantos profissionais dividem o mesmo CNPJ (a EquipeDoc, issue 46). O CPF só sai daqui
 * para virar `documentoParaMostrar`: a página mostra mascarado.
 */
export const lerRecebedor = cache(async (profissionalId: number): Promise<Recebedor | null> => {
  const db = criarClienteAdmin();
  const { data, error } = await db.from("profissionais").select("id, nome, cnpj, cpf, razao_social").eq("id", profissionalId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  let colegas = 0;
  if (data.cnpj) {
    const { count, error: e } = await db.from("profissionais").select("id", { count: "exact", head: true }).eq("cnpj", data.cnpj);
    if (e) throw new Error(e.message);
    colegas = (count ?? 1) - 1;
  }
  return { id: data.id, nome: data.nome, documento: data.cnpj ?? data.cpf, razao_social: data.razao_social, colegas };
});

/** Os profissionais que recebem pelo mesmo CNPJ, por nome. */
export async function lerProfissionaisDoCnpj(cnpj: string): Promise<{ id: number; nome: string }[]> {
  const { data, error } = await criarClienteAdmin().from("profissionais").select("id, nome").eq("cnpj", cnpj).order("nome");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Os repasses do mês no Omie (issue 51), por médico: um por unidade, com o estado e a última decisão. Numa aba de
 * unidade, só o daquela unidade. Mês antes da data de corte não tem nenhum.
 */
export const lerRepassesNoOmie = cache(async (mes: Mes, aba: Aba): Promise<Map<number, RepasseNoOmie[]>> => {
  const { data, error } = await criarClienteAdmin()
    .rpc("repasses_do_mes_no_omie", { p_mes: mes })
    .select(
      "chave, profissional_id, unidade, app, valor:valor::text, bloqueios, situacao, erro, codigo_omie, envio_ligado, decisao, motivo, decidido_em, decidido_por",
    )
    .order("chave");
  if (error) throw new Error(`repasses de ${mes} no Omie: ${error.message}`);
  const linhas = (data ?? []) as unknown as RepasseNoOmie[];
  // A data da baixa no Omie dos repasses enviados (issue 28): o repasse é sempre conta a pagar.
  const enviados = linhas.filter((r) => r.situacao === "enviado" && r.app && r.codigo_omie);
  const pagos = await lerBaixas(criarClienteAdmin(), enviados.map((r) => ({ app: r.app, natureza: "pagar", codigo_omie: r.codigo_omie })));
  const porMedico = new Map<number, RepasseNoOmie[]>();
  for (const l of linhas) {
    const r = { ...l, pago_em: pagos.get(`${l.app}:pagar:${l.codigo_omie}`) ?? null };
    if (r.profissional_id === null || (aba !== "todas" && r.unidade !== aba)) continue;
    porMedico.set(r.profissional_id, [...(porMedico.get(r.profissional_id) ?? []), r]);
  }
  return porMedico;
});
