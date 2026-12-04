import { criarLimitador, relogioReal, type Relogio } from "@/conectores/prodoctor/limitador";
import { comRetentativas } from "@/conectores/prodoctor/retentativa";

const URL_BASE = "https://app.omie.com.br/api/v1";

/** O Omie respondeu com erro. Nunca carrega a chave nem o segredo. */
export class ErroDoOmie extends Error {
  constructor(
    readonly status: number,
    readonly chamada: string,
    readonly codigoDaFalha: string | undefined,
    readonly falha: string | undefined,
  ) {
    super(`Omie respondeu ${status} em ${chamada}${falha ? `: ${falha}` : ""}${codigoDaFalha ? ` (${codigoDaFalha})` : ""}`);
    this.name = "ErroDoOmie";
  }
}

/** O pedido nem chegou ao Omie (DNS, conexão, timeout). */
export class ErroDeRedeOmie extends Error {
  constructor(
    readonly chamada: string,
    causa: unknown,
  ) {
    super(`Falha de rede ao chamar o Omie em ${chamada}: ${causa instanceof Error ? causa.message : String(causa)}`, { cause: causa });
    this.name = "ErroDeRedeOmie";
  }
}

const SEM_REGISTROS = /n[ãa]o existem registros/i;
const NAO_ENCONTRADO = /n[ãa]o (foi )?(encontrad|cadastrad|localizad)|n[ãa]o existe |exclu[íi]d/i;
const PASSAGEIRA = /too many|consumo redundante|j[áa] foi realizada|bloquead|indispon[íi]vel|tempo limite|timeout|tente novamente|sobrecarg/i;

/** A página pedida não tem registros: o Omie responde isso como erro, mas é o fim da listagem. */
export const ehSemRegistros = (erro: unknown) => erro instanceof ErroDoOmie && SEM_REGISTROS.test(erro.falha ?? "");

/** O registro consultado não existe mais no Omie (excluído depois do aviso). */
export const ehNaoEncontrado = (erro: unknown) =>
  erro instanceof ErroDoOmie && !ehSemRegistros(erro) && NAO_ENCONTRADO.test(erro.falha ?? "");

/**
 * Vale tentar de novo: falha de rede, limite de consumo (429), bloqueio temporário (425, 30 min), servidor fora
 * (502 a 504) ou um 500 cuja mensagem fala de limite, consumo redundante ou instabilidade. Um 500 com outra mensagem é
 * pedido inválido ou credencial errada: refazer não muda nada.
 */
export function ehFalhaPassageiraOmie(erro: unknown): boolean {
  if (erro instanceof ErroDeRedeOmie) return true;
  if (!(erro instanceof ErroDoOmie)) return false;
  if ([425, 429, 502, 503, 504].includes(erro.status)) return true;
  if (erro.status >= 500) return !erro.falha || PASSAGEIRA.test(erro.falha);
  return false;
}

export type ClienteOmie = {
  /** Uma chamada, já com limite de ritmo e novas tentativas. `param` vai como o único item da lista. */
  chamar: (servico: string, call: string, param: Record<string, unknown>) => Promise<unknown>;
};

/** Nome das variáveis da credencial de um app: OMIE_STELLA_APP_KEY e OMIE_STELLA_APP_SECRET. */
export const variaveisDoApp = (app: string) => {
  const prefixo = `OMIE_${app.toUpperCase()}`;
  return { chave: `${prefixo}_APP_KEY`, segredo: `${prefixo}_APP_SECRET` };
};

/** Apps com credencial completa no ambiente, em minúsculas ("stella", "sabin"). */
export function appsConfigurados(ambiente: Record<string, string | undefined>): string[] {
  return Object.keys(ambiente)
    .map((v) => /^OMIE_([A-Z][A-Z0-9_]*)_APP_KEY$/.exec(v)?.[1]?.toLowerCase())
    .filter((app): app is string => Boolean(app))
    .filter((app) => {
      const v = variaveisDoApp(app);
      return Boolean(ambiente[v.chave]) && Boolean(ambiente[v.segredo]);
    })
    .sort();
}

/**
 * Cliente de um app (um CNPJ). O Omie aceita 240 chamadas por minuto por app e método; o Hub fica em 120 por app,
 * uma de cada vez, para sobrar folga ao financeiro e a outras integrações.
 */
export function criarClienteOmie({
  app,
  ambiente = process.env,
  fetch: fazerFetch = globalThis.fetch,
  relogio = relogioReal,
}: {
  app: string;
  ambiente?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  relogio?: Relogio;
}): ClienteOmie {
  const v = variaveisDoApp(app);
  const chave = ambiente[v.chave];
  const segredo = ambiente[v.segredo];
  if (!chave || !segredo) {
    const faltando = [!chave && v.chave, !segredo && v.segredo].filter(Boolean);
    throw new Error(`Credencial do Omie ausente para o app "${app}": defina ${faltando.join(" e ")}.`);
  }
  const aguardarVez = criarLimitador({ maxPorJanela: 120, janelaMs: 60_000, relogio });

  const chamar: ClienteOmie["chamar"] = (servico, call, param) =>
    comRetentativas(
      async () => {
        await aguardarVez();
        const resposta = await fazerFetch(`${URL_BASE}/${servico}/`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "HubFinanceiroGastrocenter/1.0" },
          body: JSON.stringify({ call, app_key: chave, app_secret: segredo, param: [param] }),
        }).catch((causa: unknown) => {
          throw new ErroDeRedeOmie(call, causa);
        });
        const corpo = await resposta.json().catch((causa: unknown) => {
          if (causa instanceof TypeError) throw new ErroDeRedeOmie(call, causa);
          return undefined;
        });
        const falha = lerFalha(corpo, resposta.ok);
        // O Omie às vezes responde 200 com a falha (faultstring) no corpo.
        if (!resposta.ok || falha.falha) {
          throw new ErroDoOmie(resposta.ok ? 500 : resposta.status, call, falha.codigo, mascarar(falha.falha, [chave, segredo]));
        }
        if (corpo === undefined) throw new ErroDoOmie(resposta.status, call, undefined, "resposta sem JSON");
        return corpo;
      },
      { relogio, ehPassageira: ehFalhaPassageiraOmie },
    );

  return { chamar };
}

/** Em resposta 200 só `faultstring` é falha; num erro HTTP vale também o `message` do limitador ("Too Many Requests"). */
function lerFalha(corpo: unknown, ok: boolean): { codigo?: string; falha?: string } {
  if (corpo === null || typeof corpo !== "object") return {};
  const c = corpo as Record<string, unknown>;
  const texto = (x: unknown) => (typeof x === "string" && x ? x : undefined);
  return { codigo: texto(c.faultcode), falha: texto(c.faultstring) ?? (ok ? undefined : texto(c.message)) };
}

function mascarar(texto: string | undefined, segredos: string[]): string | undefined {
  return segredos.reduce((t, segredo) => t?.replaceAll(segredo, "***"), texto);
}
