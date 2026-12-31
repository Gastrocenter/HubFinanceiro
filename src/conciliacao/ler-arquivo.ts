import { createHash } from "node:crypto";
import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";
import { protegerDocumento, protegerHistorico } from "./proteger-historico";

/**
 * O extrato baixado do banco (OFX ou CSV), para as contas correntes fora da Omie.CASH (issue 56, ADR-0009). Regra pura:
 * recebe o texto e devolve os movimentos, já sem nome e CPF de quem pagou (ADR-0005). Um lançamento que não dá para ler
 * recusa o arquivo inteiro, com a linha: importar pela metade daria um extrato que não fecha.
 */
export type MovimentoDoArquivo = {
  /** A mesma linha, lida de novo, tem a mesma chave. */
  codigo: string;
  /** "AAAA-MM-DD". */
  data: string;
  /** Com sinal e duas casas: entrada positiva, saída negativa. */
  valor: ValorExato;
  historico: string;
  documento: string | null;
};

export type ArquivoDoExtrato = {
  formato: "ofx" | "csv";
  /** O número da conta escrito no OFX; o CSV não traz. */
  contaDoArquivo: string | null;
  saldo: ValorExato | null;
  de: string;
  ate: string;
  movimentos: MovimentoDoArquivo[];
  /** Lançamentos com data depois de hoje, deixados de fora: ainda não aconteceram. */
  futuros: number;
};

/** O motivo da recusa, escrito para quem importa. */
export class ArquivoInvalido extends Error {}

const LIMITE_DE_MOVIMENTOS = 5000;

type Cru = { data: string; valor: ValorExato; historico: string; documento: string | null; id: string | null };

/** Bancos exportam em UTF-8 ou em Windows-1252. */
export function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** "R$ -1.350,00", "1350.5", "120,00 D" → "-1350.00", "1350.50", "-120.00". Formato ambíguo ("1.234") é nulo. */
export function valorDoArquivo(texto: string): ValorExato | null {
  let t = texto.replace(/R\$|[\s\u00a0"]/g, "").replace(/\u2212/g, "-").toUpperCase();
  let negativo = false;
  const letra = /^(.*\d)([DC])$/.exec(t);
  if (letra) {
    t = letra[1];
    negativo = letra[2] === "D";
  }
  if (/\d-$/.test(t)) {
    t = t.slice(0, -1);
    negativo = true;
  }
  if (/^[+-]/.test(t)) {
    negativo = negativo || t.startsWith("-");
    t = t.slice(1);
  }
  let normal: string;
  if (/^(\d{1,3}(\.\d{3})+|\d+),\d{1,2}$/.test(t)) normal = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(t)) normal = t.replace(/,/g, "");
  else if (/^\d+(\.\d{1,2})?$/.test(t)) normal = t;
  else return null;
  const [inteiro, fracao = ""] = normal.split(".");
  const semZeros = inteiro.replace(/^0+(?=\d)/, "");
  const valor = `${semZeros}.${fracao.padEnd(2, "0")}`;
  return negativo && valor !== "0.00" ? `-${valor}` : valor;
}

/** "02/12/2026", "02-12-26" ou "2026-12-02" → "2026-12-02"; data que não existe é nula. */
export function dataDoArquivo(texto: string): string | null {
  const t = texto.trim();
  const br = /^(\d{2})[/-](\d{2})[/-](\d{4}|\d{2})(?:\s.*)?$/.exec(t);
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(t);
  const [ano, mes, dia] = br ? [br[3].length === 2 ? `20${br[3]}` : br[3], br[2], br[1]] : iso ? iso.slice(1) : [];
  if (!ano) return null;
  const d = new Date(Date.UTC(+ano, +mes - 1, +dia));
  return d.getUTCFullYear() === +ano && d.getUTCMonth() === +mes - 1 && d.getUTCDate() === +dia ? `${ano}-${mes}-${dia}` : null;
}

/** "SALDO DO DIA" e "S A L D O" são posição da conta, não movimento. */
const ehSaldo = (historico: string) => /^s\s*a\s*l\s*d\s*o\b/i.test(historico.trim());

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const entidades: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const semEntidades = (t: string) => t.replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, e: string) => entidades[e.toLowerCase()]);

function lerOfx(texto: string): { movimentos: Cru[]; conta: string | null; saldo: ValorExato | null } {
  // No OFX antigo (SGML) a etiqueta pode não fechar: o valor vai até a próxima etiqueta ou o fim da linha.
  const campo = (bloco: string, etiqueta: string) =>
    semEntidades((new RegExp(`<${etiqueta}>([^<\\r\\n]*)`, "i").exec(bloco)?.[1] ?? "").trim());
  const contas = new Set([...texto.matchAll(/<ACCTID>([^<\r\n]*)/gi)].map((m) => m[1].trim()).filter(Boolean));
  if (contas.size > 1) throw new ArquivoInvalido("O arquivo traz mais de uma conta. Baixe no banco o extrato de uma conta por vez.");

  const movimentos = texto
    .split(/<STMTTRN>/i)
    .slice(1)
    .flatMap((resto, i): Cru[] => {
      const bloco = resto.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
      const partes = [...new Set([campo(bloco, "NAME"), campo(bloco, "MEMO")].filter(Boolean))];
      const historico = partes.join(" ") || "Sem histórico";
      if (ehSaldo(historico)) return [];
      const d = campo(bloco, "DTPOSTED");
      const data = dataDoArquivo(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`);
      const valor = valorDoArquivo(campo(bloco, "TRNAMT"));
      if (!data) throw new ArquivoInvalido(`O ${i + 1}º lançamento do arquivo está sem uma data válida. Baixe o extrato de novo no banco.`);
      if (!valor) throw new ArquivoInvalido(`O ${i + 1}º lançamento do arquivo está sem um valor válido. Baixe o extrato de novo no banco.`);
      return [{ data, valor, historico, documento: campo(bloco, "CHECKNUM") || null, id: campo(bloco, "FITID") || null }];
    });
  const saldo = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|<AVAILBAL>|$)/i.exec(texto)?.[1];
  return { movimentos, conta: [...contas][0] ?? null, saldo: saldo ? valorDoArquivo(campo(saldo, "BALAMT")) : null };
}

function celulas(linha: string, separador: string): string[] {
  const saida: string[] = [];
  let atual = "";
  let entreAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (entreAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else entreAspas = !entreAspas;
    } else if (c === separador && !entreAspas) {
      saida.push(atual.trim());
      atual = "";
    } else atual += c;
  }
  saida.push(atual.trim());
  return saida;
}

type Colunas = { data: number; historico: number[]; valor: number; credito: number; debito: number; tipo: number; documento: number };

/** As colunas pelo nome no cabeçalho, ou nulo se a linha não é o cabeçalho. */
function lerCabecalho(linha: string[]): Colunas | null {
  const nomes = linha.map(semAcento);
  const achar = (r: RegExp) => nomes.findIndex((n) => r.test(n));
  const c: Colunas = {
    data: achar(/^(data|dt)\b/),
    historico: nomes.flatMap((n, i) => (/^(historico|descricao|lancamento|detalh|memo)/.test(n) ? [i] : [])),
    valor: achar(/^valor\b/),
    credito: achar(/^(credito|entrada)s?\b/),
    debito: achar(/^(debito|saida)s?\b/),
    tipo: achar(/^(tipo\b|natureza\b|d\/c$|c\/d$)/),
    documento: achar(/^(documento|docto|doc|n[ºo.]* ?(do )?doc)/),
  };
  return c.data >= 0 && c.historico.length > 0 && (c.valor >= 0 || (c.credito >= 0 && c.debito >= 0)) ? c : null;
}

function lerCsv(texto: string): Cru[] {
  const linhas = texto.replace(/^\ufeff/, "").split(/\r?\n/);
  const separador = linhas.some((l) => l.split(";").length > 2) ? ";" : linhas.some((l) => l.split("\t").length > 2) ? "\t" : ",";
  const tabela = linhas.map((l) => celulas(l, separador));
  // O cabeçalho pode vir depois de linhas com o nome do banco e o período.
  const topo = tabela.findIndex((l) => lerCabecalho(l) !== null);
  const colunas: Colunas = topo >= 0 ? lerCabecalho(tabela[topo])! : { data: 0, historico: [1], valor: 2, credito: -1, debito: -1, tipo: -1, documento: -1 };

  const movimentos: Cru[] = [];
  for (let i = topo + 1; i < tabela.length; i++) {
    const l = tabela[i];
    const celula = (c: number) => (c >= 0 ? (l[c] ?? "") : "");
    const historico = [...new Set(colunas.historico.map(celula).filter(Boolean))].join(" ");
    const usaColunas = colunas.valor < 0;
    const credito = celula(colunas.credito);
    const debito = celula(colunas.debito);
    const textoDoValor = usaColunas ? credito || debito : celula(colunas.valor);
    if (ehSaldo(historico) || (!textoDoValor && !dataDoArquivo(celula(colunas.data)))) continue;
    // Rodapé: "Total;;1.000,00".
    if (!celula(colunas.data) && !historico) continue;
    if (/^(total|saldo)/.test(semAcento(celula(colunas.data)))) continue;

    const onde = `Linha ${i + 1} do arquivo`;
    const data = dataDoArquivo(celula(colunas.data));
    if (!data) throw new ArquivoInvalido(`${onde}: não reconheci a data. Use dia/mês/ano, como 02/12/2026.`);
    let valor: ValorExato | null;
    if (usaColunas) {
      const [entrada, saida] = [credito ? valorDoArquivo(credito) : "0.00", debito ? valorDoArquivo(debito) : "0.00"];
      if (entrada === null || saida === null) valor = null;
      else if (entrada !== "0.00" && saida !== "0.00") throw new ArquivoInvalido(`${onde}: tem crédito e débito ao mesmo tempo.`);
      else valor = saida !== "0.00" ? `-${saida.replace("-", "")}` : entrada;
    } else {
      valor = valorDoArquivo(textoDoValor);
      const saida = /^(d|deb|debito|saida)\b/.test(semAcento(celula(colunas.tipo)));
      if (valor && saida && !valor.startsWith("-") && valor !== "0.00") valor = `-${valor}`;
    }
    if (!valor) throw new ArquivoInvalido(`${onde}: não reconheci o valor. Use centavos com vírgula, como 1.350,00.`);
    movimentos.push({ data, valor, historico: historico || "Sem histórico", documento: celula(colunas.documento) || null, id: null });
  }
  return movimentos;
}

export function lerArquivoDoExtrato(texto: string, hoje: string): ArquivoDoExtrato {
  const ofx = /<OFX>|<STMTTRN>/i.test(texto);
  const { movimentos: crus, conta, saldo } = ofx ? lerOfx(texto) : { movimentos: lerCsv(texto), conta: null, saldo: null };

  const valendo = crus.filter((m) => m.valor !== "0.00");
  const passados = valendo.filter((m) => m.data <= hoje);
  if (passados.length === 0)
    throw new ArquivoInvalido(
      ofx
        ? "O arquivo não tem nenhum lançamento até hoje. Confira o período escolhido no banco."
        : "Não encontrei lançamentos no arquivo. O CSV precisa das colunas data, histórico e valor; se puder, baixe em OFX.",
    );
  if (passados.length > LIMITE_DE_MOVIMENTOS)
    throw new ArquivoInvalido(`O arquivo tem mais de ${LIMITE_DE_MOVIMENTOS} lançamentos. Baixe um período menor.`);

  // Duas tarifas iguais no mesmo dia são dois movimentos: a posição entre as iguais entra na chave.
  const vistos = new Map<string, number>();
  const movimentos = passados.map((m): MovimentoDoArquivo => {
    const historico = protegerHistorico(m.historico, !m.valor.startsWith("-"));
    // Há banco que repete o FITID entre lançamentos diferentes: a data e o valor entram junto.
    const base = [m.id ? `id:${m.id}` : `h:${historico}`, m.data, m.valor].join("|");
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return {
      codigo: `ARQ-${createHash("sha256").update(`${base}|${n}`).digest("hex").slice(0, 32)}`,
      data: m.data,
      valor: m.valor,
      historico,
      documento: protegerDocumento(m.documento),
    };
  });
  const datas = movimentos.map((m) => m.data).sort();
  return {
    formato: ofx ? "ofx" : "csv",
    contaDoArquivo: conta,
    saldo,
    de: datas[0],
    ate: datas[datas.length - 1],
    movimentos,
    futuros: valendo.length - passados.length,
  };
}

/**
 * Os movimentos que o Hub ainda não tem. Além da chave, compara data e valor com as linhas do Hub que não estão neste
 * arquivo: é a mesma linha com outra chave (baixada antes em CSV, agora em OFX; ou o banco trocou o identificador).
 */
export function separarNovos(
  movimentos: readonly MovimentoDoArquivo[],
  noHub: readonly { codigo: string; data: string; valor: ValorExato }[],
): MovimentoDoArquivo[] {
  const chave = (m: { data: string; valor: ValorExato }) => `${m.data}|${arredondarParaCentavos(m.valor)}`;
  const doArquivo = new Set(movimentos.map((m) => m.codigo));
  const codigosNoHub = new Set(noHub.map((l) => l.codigo));
  const semPar = new Map<string, number>();
  for (const l of noHub) if (!doArquivo.has(l.codigo)) semPar.set(chave(l), (semPar.get(chave(l)) ?? 0) + 1);
  return movimentos.filter((m) => {
    if (codigosNoHub.has(m.codigo)) return false;
    const restam = semPar.get(chave(m)) ?? 0;
    if (restam === 0) return true;
    semPar.set(chave(m), restam - 1);
    return false;
  });
}

/**
 * Se o número da conta do arquivo é o da conta do Omie; nulo quando falta um dos dois. Os bancos escrevem com ou sem
 * agência, zeros à esquerda e dígito, então basta um conter o outro.
 */
export function contaConfere(doArquivo: string | null, doOmie: string | null): boolean | null {
  const [a, b] = [doArquivo, doOmie].map((t) => (t ?? "").replace(/\D/g, "").replace(/^0+/, ""));
  if (a.length < 4 || b.length < 4) return null;
  return a.includes(b) || b.includes(a) || a.includes(b.slice(0, -1)) || b.includes(a.slice(0, -1));
}
