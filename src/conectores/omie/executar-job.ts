import type { Relogio } from "@/conectores/prodoctor/limitador";
import { ehFalhaPassageiraOmie, ehNaoEncontrado, ehSemRegistros, type ClienteOmie } from "./cliente";
import { lerBaixasDosMovimentos, type BaixaDoOmie } from "./baixas";
import { lerPaginaDaResposta, normalizarRegistro, type RegistroOmie } from "./normalizar";
import { SERVICOS, pedidoDaPagina, type TipoNormalizado, type TipoOmie } from "./servicos";

export type JobOmie = {
  id: string;
  app: string;
  tipo: TipoOmie;
  modo: "listar" | "consultar";
  /** Listar: o filtro de alteração (ou vazio). Consultar: `{ codigo }`. */
  filtro: Record<string, unknown>;
  completa: boolean;
  proximaPagina: number;
};

export type RegistroLido = RegistroOmie & { dados: unknown };

/** Onde o progresso vai. Em produção, o Postgres; nos testes, memória. */
export type RepositorioOmie = {
  /** Guarda a resposta como veio, antes de normalizar. Idempotente por (job, página). */
  salvarPagina: (job: JobOmie, pagina: number, pedido: Record<string, unknown>, bruto: unknown) => Promise<void>;
  gravarRegistros: (job: JobOmie, tipo: TipoNormalizado, registros: RegistroLido[]) => Promise<void>;
  marcarExcluido: (job: JobOmie, tipo: TipoNormalizado, codigoOmie: string) => Promise<void>;
  /** A baixa de cada título lida dos movimentos (issue 28). */
  gravarBaixas: (job: JobOmie, baixas: BaixaDoOmie[]) => Promise<void>;
  /** Fim de uma listagem completa: quem não apareceu saiu do Omie. */
  marcarAusentes: (jobId: string) => Promise<number>;
  avancar: (jobId: string, proximaPagina: number) => Promise<void>;
  concluir: (jobId: string) => Promise<void>;
  registrarErro: (jobId: string, mensagem: string, definitivo: boolean) => Promise<void>;
};

export type ResultadoDoJobOmie = "concluido" | "pausado" | "falhou";

/** Teto contra uma API que ignore a paginação: 1000 páginas de 50 são 50 mil registros de um tipo. */
export const MAX_PAGINAS = 1000;

const normalizado = (tipo: TipoOmie): tipo is TipoNormalizado => tipo !== "movimento";

export async function executarJobOmie(
  job: JobOmie,
  { cliente, repositorio, relogio, prazoFinal }: { cliente: ClienteOmie; repositorio: RepositorioOmie; relogio: Relogio; prazoFinal: number },
): Promise<ResultadoDoJobOmie> {
  try {
    if (job.modo === "consultar") return await consultar(job, cliente, repositorio);

    const servico = SERVICOS[job.tipo];
    for (let pagina = job.proximaPagina; ; pagina++) {
      // Não começa página nova depois do prazo: a próxima rodada continua daqui.
      if (relogio.agora() >= prazoFinal) return "pausado";
      if (pagina > MAX_PAGINAS) throw new Error(`${servico.listar}: passou de ${MAX_PAGINAS} páginas sem terminar.`);

      const pedido = pedidoDaPagina(job.tipo, job.filtro, pagina);
      let resposta: unknown;
      try {
        resposta = await cliente.chamar(servico.servico, servico.listar, pedido);
      } catch (erro) {
        // O Omie avisa "não existem registros para a página" como erro: é o fim da lista.
        if (ehSemRegistros(erro)) return await terminar(job, repositorio);
        throw erro;
      }
      const { registros, totalDePaginas } = lerPaginaDaResposta(job.tipo, resposta);
      // Bruto antes de normalizar (ADR-0002): se a normalização falhar, a resposta já está guardada.
      await repositorio.salvarPagina(job, pagina, pedido, resposta);
      if (normalizado(job.tipo) && registros.length > 0) {
        const tipo = job.tipo;
        await repositorio.gravarRegistros(job, tipo, registros.map((r) => ({ ...normalizarRegistro(tipo, r), dados: r })));
      }
      if (job.tipo === "movimento") {
        const baixas = lerBaixasDosMovimentos(registros);
        if (baixas.length > 0) await repositorio.gravarBaixas(job, baixas);
      }
      await repositorio.avancar(job.id, pagina + 1);
      if (registros.length === 0 || pagina >= totalDePaginas) return await terminar(job, repositorio);
    }
  } catch (erro) {
    const definitivo = !ehFalhaPassageiraOmie(erro);
    await repositorio.registrarErro(job.id, erro instanceof Error ? erro.message : String(erro), definitivo);
    return definitivo ? "falhou" : "pausado";
  }
}

async function terminar(job: JobOmie, repositorio: RepositorioOmie): Promise<ResultadoDoJobOmie> {
  if (job.completa) await repositorio.marcarAusentes(job.id);
  await repositorio.concluir(job.id);
  return "concluido";
}

async function consultar(job: JobOmie, cliente: ClienteOmie, repositorio: RepositorioOmie): Promise<ResultadoDoJobOmie> {
  const { tipo } = job;
  const consulta = SERVICOS[tipo].consultar;
  const codigo = typeof job.filtro.codigo === "string" ? job.filtro.codigo : null;
  if (!consulta || !normalizado(tipo) || !codigo) throw new Error(`Job ${job.id}: ${tipo} não tem consulta por código.`);

  const pedido = { [consulta.campo]: Number(codigo) };
  try {
    const resposta = await cliente.chamar(SERVICOS[tipo].servico, consulta.call, pedido);
    await repositorio.salvarPagina(job, 1, pedido, resposta);
    await repositorio.gravarRegistros(job, tipo, [{ ...normalizarRegistro(tipo, resposta), dados: resposta }]);
  } catch (erro) {
    // Excluído no Omie depois do aviso: o Hub marca, nunca apaga.
    if (!ehNaoEncontrado(erro)) throw erro;
    await repositorio.marcarExcluido(job, tipo, codigo);
  }
  await repositorio.concluir(job.id);
  return "concluido";
}
