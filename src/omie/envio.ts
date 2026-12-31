/**
 * O que vai ao Omie em cada envio (issue 26, ADR-0006). Quem forma os títulos é o banco (`titulos_do_omie`, uma regra
 * só para a fila, as pendências e os testes); aqui cada título vira o pedido da API, o resumo da confirmação e o texto
 * da tela. Nada daqui fala com o Omie nem com o banco.
 */
import { formatarDocumento } from "@/cadastros/documento";
import { dataDoOmie } from "@/conectores/omie/servicos";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { somarValores, type ValorExato } from "@/dominio/valor";

export type Situacao = "nova" | "erro" | "mudou" | "mudou_com_baixa" | "enviado" | "cancelado";

/** O que o ProDoctor dizia do título: guardado a cada envio, comparado depois para achar "mudou no ProDoctor". */
export type Origem = {
  vencimento?: string;
  valor?: string;
  contas?: number[];
  unidade?: string | null;
  item?: string;
  cliente?: string;
  /**
   * Repasse (issue 27): um título por médico, unidade e mês. `lotes` são os lotes do ProDoctor do mês; `anterior` é o
   * débito que veio dos meses anteriores e `do_mes` a soma dos lotes, os dois em centavos.
   */
  mes?: string;
  lotes?: string[];
  anterior?: string;
  do_mes?: string;
  /** De quem é o repasse: o fornecedor pode ser um grupo, como a EquipeDoc, que recebe por vários médicos (issue 46). */
  medico?: string;
};

/** Uma linha de `fila_do_omie` (as mesmas colunas de `titulos_do_omie`). */
export type TituloDaFila = {
  chave: string;
  app: string;
  unidade: string | null;
  natureza: "pagar" | "receber";
  tipo: "conta" | "taxa_de_cartao" | "repasse";
  contas: (number | string)[];
  numeros: string[] | null;
  vencimento: string;
  /** Texto exato: a leitura pede `valor::text` (SELECT_DA_FILA). */
  valor: ValorExato;
  natureza_do_plano: string | null;
  item: string | null;
  categoria: string | null;
  codigo_categoria: string | null;
  codigo_departamento: string | null;
  id_conta_corrente: string | null;
  cliente_nome: string | null;
  cliente_codigo_omie: string | null;
  cliente_integracao: string | null;
  /** O CNPJ ou CPF de quem recebe o repasse (issues 27 e 47); null nos outros títulos. */
  cliente_documento: string | null;
  cliente_a_criar: boolean;
  bloqueios: string[];
  situacao: Situacao;
  origem: Origem | null;
  enviado: Origem | null;
  codigo_omie: string | null;
  erro: string | null;
  envio_ligado: boolean;
  /** Nome dos pacientes das contas do título (ADR-0011), lido à parte pelo repositório; vai só na observação. */
  pacientes?: string[];
};

const NOME_DO_BLOQUEIO: Record<string, string> = {
  unidade: "sem unidade",
  categoria: "sem categoria do Omie ligada",
  categoria_de_despesa: "conta a receber num item de despesa: o Omie não aceita",
  departamento: "sem departamento da unidade",
  conta_corrente: "sem conta corrente da unidade",
  cliente: "sem fornecedor ou cliente",
  cliente_excluido: "o cadastro ligado foi excluído no Omie",
  valor: "valor zero ou negativo",
  ja_enviada: "uma das contas já está noutro título enviado",
  saiu_do_prodoctor: "as contas sumiram do ProDoctor: só dá para cancelar",
  medico_sem_pj: "médico sem CNPJ ou CPF no Hub",
  // Issue 51: o repasse só vai aprovado por quem tem `aprovar_despesa`.
  sem_aprovacao: "esperando aprovação",
  devolvido: "devolvido por quem aprova",
};

/** "Sem categoria do Omie ligada e sem conta corrente da unidade". Bloqueio que a tela não conhece aparece cru. */
export function textoDosBloqueios(bloqueios: readonly string[]): string {
  const nomes = bloqueios.map((b) => NOME_DO_BLOQUEIO[b] ?? b);
  if (nomes.length === 0) return "";
  const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  return lista.charAt(0).toUpperCase() + lista.slice(1);
}

/** O fornecedor ou cliente na tela; no repasse pago a um CNPJ com outro nome, também o médico. */
export function nomeNaFila(t: Pick<TituloDaFila, "cliente_nome" | "origem">): string {
  const nome = t.cliente_nome ?? "—";
  const medico = t.origem?.medico;
  return medico && medico !== nome ? `${nome} · ${medico}` : nome;
}

/** O motivo de o título não poder ir agora, ou null se pode. A chave desligada vem antes de qualquer falta. */
export function motivoParaNaoEnviar(t: TituloDaFila): string | null {
  if (!t.envio_ligado) return "O envio deste app está desligado.";
  if (t.bloqueios.length > 0) return `${textoDosBloqueios(t.bloqueios)}.`;
  if (t.situacao !== "nova" && t.situacao !== "erro" && t.situacao !== "mudou") return "Não está na fila.";
  return null;
}

/** As colunas de `fila_do_omie`, com o valor como texto exato (CODING_STANDARDS, ADR-0004). */
export const SELECT_DA_FILA =
  "chave, app, unidade, natureza, tipo, contas, numeros, vencimento, valor:valor::text, natureza_do_plano, item, categoria, " +
  "codigo_categoria, codigo_departamento, id_conta_corrente, cliente_nome, cliente_codigo_omie, cliente_integracao, " +
  "cliente_documento, cliente_a_criar, bloqueios, situacao, origem, enviado, codigo_omie, erro, envio_ligado";

/**
 * O valor do título como número JSON, que é o que a API do Omie aceita. Sai dos centavos exatos (o arredondamento
 * único de `arredondarParaCentavos`): centavos inteiros divididos por 100 viram o double mais próximo, cujo texto no
 * JSON é o mesmo decimal. Exceção ao "nunca Number em dinheiro" (CODING_STANDARDS): só aqui, na borda da API.
 */
export function valorParaOmie(valor: ValorExato): number {
  return Number(arredondarParaCentavos(valor)) / 100;
}

/**
 * O cadastro que o envio cria por `UpsertCliente` (geral/clientes): o genérico, o fornecedor ou, no repasse, quem
 * recebe pelo médico, com o CNPJ ou CPF do Hub. O paciente não vira cadastro (ADR-0011): vai só na observação do título.
 */
export function pedidoDoCliente(t: TituloDaFila): Record<string, unknown> {
  if (!t.cliente_integracao || !t.cliente_nome) throw new Error(`O título ${t.chave} não tem cliente para criar.`);
  return {
    codigo_cliente_integracao: t.cliente_integracao,
    razao_social: t.cliente_nome.slice(0, 60),
    nome_fantasia: t.cliente_nome.slice(0, 100),
    ...(t.cliente_documento ? { cnpj_cpf: formatarDocumento(t.cliente_documento) } : {}),
    tags: [{ tag: t.natureza === "pagar" ? "Fornecedor" : "Cliente" }],
  };
}

/** A observação do título: de onde ele veio e, na conta de paciente, o nome dele (ADR-0011). */
function observacao(t: TituloDaFila): string {
  const numeros = t.numeros ?? [];
  if (t.tipo === "taxa_de_cartao") {
    return `Hub: taxas de cartão de ${dataDoOmie(t.vencimento)}, ${numeros.length} conta(s) do ProDoctor (${numeros.join(", ")}).`;
  }
  if (t.tipo === "repasse") {
    const medico = t.origem?.medico ? ` de ${t.origem.medico}` : "";
    const mes = t.origem?.mes ? `, ${rotuloDoMes(t.origem.mes)}` : "";
    const lotes = `${numeros.length === 1 ? "lote" : "lotes"} ${numeros.join(", ")} do ProDoctor`;
    const anterior = BigInt(t.origem?.anterior ?? "0");
    const debito = anterior < 0n ? `, menos o débito anterior de ${formatarCentavos(-anterior)}` : "";
    return `Hub: repasse médico${medico}${mes}, ${lotes}${debito}.`;
  }
  const pacientes = t.pacientes?.length ? ` Paciente: ${[...new Set(t.pacientes)].join(", ")}.` : "";
  return `Hub: conta ${numeros.join(", ")} do ProDoctor.${pacientes}`;
}

/**
 * O título para `UpsertContaPagar` ou `UpsertContaReceber`. A chave vai como `codigo_lancamento_integracao`: reenviar
 * atualiza o mesmo título. Fornecedor ligado vai pelo código do Omie; o resto pelo código de integração do Hub.
 */
export function pedidoDoTitulo(t: TituloDaFila): Record<string, unknown> {
  const faltando = [
    !t.codigo_categoria && "categoria",
    !t.codigo_departamento && "departamento",
    !t.id_conta_corrente && "conta corrente",
    !t.cliente_codigo_omie && !t.cliente_integracao && "cliente",
  ].filter(Boolean);
  if (faltando.length > 0) throw new Error(`O título ${t.chave} está sem ${faltando.join(", ")}.`);
  const valor = valorParaOmie(t.valor);
  if (!(valor > 0)) throw new Error(`O título ${t.chave} tem valor inválido.`);
  const vencimento = dataDoOmie(t.vencimento);
  const numeros = t.numeros ?? [];

  return {
    codigo_lancamento_integracao: t.chave,
    ...(t.cliente_codigo_omie
      ? { codigo_cliente_fornecedor: Number(t.cliente_codigo_omie) }
      : { codigo_cliente_fornecedor_integracao: t.cliente_integracao }),
    data_vencimento: vencimento,
    data_previsao: vencimento,
    valor_documento: valor,
    codigo_categoria: t.codigo_categoria,
    id_conta_corrente: Number(t.id_conta_corrente),
    distribuicao: [{ cCodDep: t.codigo_departamento, nPerDep: 100 }],
    ...(t.tipo === "repasse" && t.origem?.mes
      ? { numero_documento: `RP ${t.origem.mes}` }
      : t.tipo === "conta" && numeros.length === 1
        ? { numero_documento: numeros[0].slice(0, 20) }
        : {}),
    observacao: observacao(t),
  };
}

export const CHAMADA_DO_TITULO = {
  pagar: { servico: "financas/contapagar", upsert: "UpsertContaPagar" },
  receber: { servico: "financas/contareceber", upsert: "UpsertContaReceber" },
} as const;

/** O código que o Omie devolveu, como texto; null se a resposta não trouxer. */
function lerCodigo(resposta: unknown, campo: string): string | null {
  if (resposta === null || typeof resposta !== "object") return null;
  const v = (resposta as Record<string, unknown>)[campo];
  return typeof v === "number" || (typeof v === "string" && v !== "") ? String(v) : null;
}
export const codigoDoTitulo = (resposta: unknown) => lerCodigo(resposta, "codigo_lancamento_omie");
export const codigoDoCliente = (resposta: unknown) => lerCodigo(resposta, "codigo_cliente_omie");

export type ParteDoEnvio = { app: string; titulos: number; total: ValorExato };
export type ResumoDoEnvio = {
  titulos: number;
  contas: number;
  total: ValorExato;
  porApp: ParteDoEnvio[];
  /** Os cadastros que o envio cria no Omie, um por app e código de integração. */
  aCriar: { app: string; nome: string }[];
};

/** O que a confirmação mostra: quantos, o total exato, para qual app vai cada parte e os cadastros que nascem. */
export function resumoDoEnvio(titulos: readonly TituloDaFila[]): ResumoDoEnvio {
  const apps = [...new Set(titulos.map((t) => t.app))].sort();
  const porApp = apps.map((app) => {
    const doApp = titulos.filter((t) => t.app === app);
    return { app, titulos: doApp.length, total: somarValores(doApp.map((t) => t.valor)) };
  });
  const aCriar = new Map<string, { app: string; nome: string }>();
  for (const t of titulos) {
    if (t.cliente_a_criar && t.cliente_integracao) aCriar.set(`${t.app}|${t.cliente_integracao}`, { app: t.app, nome: t.cliente_nome ?? t.cliente_integracao });
  }
  return {
    titulos: titulos.length,
    contas: titulos.reduce((s, t) => s + t.contas.length, 0),
    total: somarValores(titulos.map((t) => t.valor)),
    porApp,
    aCriar: [...aCriar.values()].sort((a, b) => a.app.localeCompare(b.app) || a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

export type Diferenca = { campo: string; antes: string; depois: string };

const ROTULO_DA_ORIGEM: [keyof Origem, string][] = [
  ["vencimento", "Vencimento"],
  ["valor", "Valor"],
  ["item", "Item do plano"],
  ["cliente", "Fornecedor ou cliente"],
  ["medico", "Médico"],
  ["unidade", "Unidade"],
  ["lotes", "Lotes do ProDoctor"],
  ["contas", "Contas"],
];

function textoDaOrigem(campo: keyof Origem, v: Origem[keyof Origem]): string {
  if (v === undefined || v === null || v === "") return "—";
  if (Array.isArray(v)) return v.join(", ");
  if (campo === "vencimento") return dataDoOmie(String(v));
  if (campo === "valor") return formatarReais(String(v));
  // `tipo|nome` do ProDoctor: a tela mostra só o nome.
  if (campo === "cliente") return String(v).split("|").pop() || "—";
  // Só o ponto do item: o prefixo é a natureza do plano.
  if (campo === "item") return String(v).split(":").slice(1).join(":") || String(v);
  return String(v);
}

/** O antes (último envio) e o depois (ProDoctor de agora) de um título que mudou. */
export function diferencasDaOrigem(antes: Origem | null, depois: Origem | null): Diferenca[] {
  return ROTULO_DA_ORIGEM.flatMap(([campo, rotulo]) => {
    const a = textoDaOrigem(campo, antes?.[campo]);
    const d = textoDaOrigem(campo, depois?.[campo]);
    return a === d ? [] : [{ campo: rotulo, antes: a, depois: d }];
  });
}

export type PerfilDoEnvio = {
  de: string;
  ate: string;
  /** Vencidos antes de hoje: a fila leva toda conta em aberto, também a de antes da data de corte (issue 26). */
  vencidos: { titulos: number; total: ValorExato };
  taxasDeCartao: { titulos: number; total: ValorExato };
};

/** De quando são os títulos do envio em massa, que não segue o mês da tela (issue 57). Pede ao menos um título. */
export function perfilDoEnvio(titulos: readonly TituloDaFila[], hoje: string): PerfilDoEnvio {
  const datas = titulos.map((t) => t.vencimento).sort();
  const parte = (escolhidos: readonly TituloDaFila[]) => ({
    titulos: escolhidos.length,
    total: somarValores(escolhidos.map((t) => t.valor)),
  });
  return {
    de: datas[0],
    ate: datas[datas.length - 1],
    vencidos: parte(titulos.filter((t) => t.vencimento < hoje)),
    taxasDeCartao: parte(titulos.filter((t) => t.tipo === "taxa_de_cartao")),
  };
}
